"""Wires every box in the pipeline diagram into a LangGraph StateGraph.

Flow:
  rewrite_query (LLM1) -> orchestrate (LLM2)
    -> [No]  direct_answer_marker -> END
    -> [Yes] retrieve -> rerank -> evaluate (LLM3)
         -> [sufficient]     grounded_answer_marker -> END
         -> [not sufficient] retry_check
              -> [retries left]  increment_retry -> improve_query (LLM) -> retrieve  (loop)
              -> [no retries]    safe_response_marker -> END

The final Main LLM Call is executed OUTSIDE the graph (streamed token-by-token to
the frontend) once the graph lands on a terminal `route` marker — LangGraph's
synchronous node execution isn't a natural fit for token streaming, so the graph
owns every decision/retrieval/evaluation step and hands off a fully-resolved
state + route to the API layer for the final streamed generation.
"""
from langgraph.graph import StateGraph, END
from .state import GraphState
from .query_rewriter import rewrite_query, improve_query_with_feedback
from .orchestrator import decide_requires_rag, route_after_orchestrator
from .retriever import retrieve_documents
from .reranker import rerank_documents
from .evaluator import evaluate_relevance, route_after_evaluator, route_after_retry_check, increment_retry_count


def _mark_direct(state: GraphState) -> GraphState:
    state["route"] = "direct"
    return state


def _mark_grounded(state: GraphState) -> GraphState:
    state["route"] = "grounded"
    return state


def _mark_safe(state: GraphState) -> GraphState:
    state["route"] = "safe"
    return state


def _passthrough(state: GraphState) -> GraphState:
    return state


def build_graph():
    g = StateGraph(GraphState)

    g.add_node("rewrite_query", rewrite_query)
    g.add_node("orchestrate", decide_requires_rag)
    g.add_node("direct_answer_marker", _mark_direct)
    g.add_node("retrieve", retrieve_documents)
    g.add_node("rerank", rerank_documents)
    g.add_node("evaluate", evaluate_relevance)
    g.add_node("grounded_answer_marker", _mark_grounded)
    g.add_node("retry_check", _passthrough)
    g.add_node("increment_retry", increment_retry_count)
    g.add_node("improve_query", improve_query_with_feedback)
    g.add_node("safe_response_marker", _mark_safe)

    g.set_entry_point("rewrite_query")
    g.add_edge("rewrite_query", "orchestrate")

    g.add_conditional_edges(
        "orchestrate",
        route_after_orchestrator,
        {"direct_answer": "direct_answer_marker", "retrieve": "retrieve"},
    )
    g.add_edge("direct_answer_marker", END)

    g.add_edge("retrieve", "rerank")
    g.add_edge("rerank", "evaluate")

    g.add_conditional_edges(
        "evaluate",
        route_after_evaluator,
        {"generate_grounded": "grounded_answer_marker", "retry_check": "retry_check"},
    )
    g.add_edge("grounded_answer_marker", END)

    g.add_conditional_edges(
        "retry_check",
        route_after_retry_check,
        {"increment_retry": "increment_retry", "safe_response": "safe_response_marker"},
    )
    g.add_edge("increment_retry", "improve_query")
    g.add_edge("improve_query", "retrieve")  # loop back to Retrieve Documents
    g.add_edge("safe_response_marker", END)

    return g.compile(debug=False)


rag_graph = build_graph()
