import { Injectable } from '@nestjs/common';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { LlmService } from './llm.service';
import { gradePrompt, improvePrompt, rewritePrompt, routePrompt, Turn } from './prompts';
import { Passage, RetrievalService } from './retrieval.service';

export type Route = 'direct' | 'grounded' | 'not_found' | 'no_documents';

const State = Annotation.Root({
  userId: Annotation<number>,
  question: Annotation<string>,
  history: Annotation<Turn[]>,
  documentIds: Annotation<number[] | undefined>,
  onStep: Annotation<((step: string) => void) | undefined>,
  query: Annotation<string>,
  passages: Annotation<Passage[]>,
  feedback: Annotation<string>,
  sufficient: Annotation<boolean>,
  retries: Annotation<number>,
  route: Annotation<Route>,
});

function parseJson(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw) ?? {};
  } catch {
    return {};
  }
}

const SMALL_TALK_PATTERNS = [
  /^(hi+|hello+|hey+|heya|yo|sup|greetings)[!.,? ]*$/i,
  /^(good\s+(morning|afternoon|evening|night|day))[!.,? ]*$/i,
  /^(how\s+are\s+you(\s+doing)?|how(['’]s|\s+is)\s+it\s+going|what(['’]s|\s+is)\s+up|whats\s+up|how\s+do\s+you\s+do)[!.,? ]*$/i,
  /^(hey|hi|hello)[,\s]+(how\s+are\s+you|how(['’]s|\s+is)\s+it\s+going|what(['’]s|\s+is)\s+up|whats\s+up)[!.,? ]*$/i,
  /^(thanks?(\s+you)?(\s+so\s+much)?|ty|thx|appreciate\s+it)[!.,? ]*$/i,
  /^(bye|goodbye|see\s+you(\s+later)?|cya|take\s+care)[!.,? ]*$/i,
  /^(ok+|okay|cool|nice|great|awesome|got\s+it|sounds\s+good|sure|alright)[!.,? ]*$/i,
  /^(just\s+)?taking\s+a\s+(quick\s+)?break\b.*$/i,
];

export function isPureSmallTalk(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  return SMALL_TALK_PATTERNS.some((re) => re.test(trimmed));
}

/**
 * rewrite -> route -> retrieve -> grade, retrying with a better query until the
 * passages are sufficient or retries run out. The final answer is streamed
 * outside the graph, based on the `route` it ends on.
 */
@Injectable()
export class RagService {
  private readonly maxRetries = Number(process.env.MAX_RETRIES ?? 3);
  private readonly graph = this.build();

  constructor(
    private readonly llm: LlmService,
    private readonly retrieval: RetrievalService,
  ) {}

  async run(
    userId: number,
    question: string,
    history: Turn[],
    documentIds?: number[],
    onStep?: (step: string) => void,
  ) {
    const result = await this.graph.invoke(
      { userId, question, history, documentIds, onStep, retries: 0, passages: [] },
      { recursionLimit: 10 + this.maxRetries * 3 },
    );
    return { route: result.route, passages: result.passages };
  }

  private build() {
    return new StateGraph(State)
      .addNode('rewrite', async (s) => {
        s.onStep?.('rewriting_query');
        return {
          query: (await this.llm.complete(rewritePrompt(s.question, s.history))) || s.question,
        };
      })
      .addNode('decide', async (s) => {
        s.onStep?.('routing');
        const reply = parseJson(await this.llm.complete(routePrompt(s.query), { json: true }));
        if (reply.requires_rag === false && (isPureSmallTalk(s.question) || isPureSmallTalk(s.query))) {
          return { route: 'direct' as const };
        }
        // nothing to search: don't spend retries on an empty library
        if (!(await this.retrieval.hasDocuments(s.userId, s.documentIds))) return { route: 'no_documents' as const };
        return {};
      })
      .addNode('retrieve', async (s) => {
        s.onStep?.('retrieving');
        return { passages: await this.retrieval.search(s.userId, s.query, s.documentIds, s.onStep) };
      })
      .addNode('grade', async (s) => {
        s.onStep?.('grading');
        const reply = parseJson(
          await this.llm.complete(gradePrompt(s.question, s.query, s.passages), { json: true }),
        );
        const sufficient =
          s.passages.length > 0 && (typeof reply.sufficient === 'boolean' ? reply.sufficient : true);
        if (sufficient) {
          let filtered = s.passages;
          if (Array.isArray(reply.relevant_indices)) {
            const picked = reply.relevant_indices
              .map((n) => Number(n))
              .filter((n) => Number.isInteger(n) && n >= 1 && n <= s.passages.length);
            const unique = [...new Set(picked)];
            if (unique.length > 0) {
              filtered = unique.map((idx) => s.passages[idx - 1]);
            }
          }
          return { sufficient, passages: filtered, route: 'grounded' as const };
        }
        if (s.retries >= this.maxRetries) return { sufficient, route: 'not_found' as const };
        return { sufficient, feedback: String(reply.feedback ?? '') };
      })
      .addNode('improve', async (s) => {
        s.onStep?.('improving_query');
        return {
          query:
            (await this.llm.complete(improvePrompt(s.question, s.query, s.feedback), { temperature: 0.3 })) ||
            s.query,
          retries: s.retries + 1,
        };
      })
      .addEdge(START, 'rewrite')
      .addEdge('rewrite', 'decide')
      .addConditionalEdges('decide', (s) => (s.route ? END : 'retrieve'), ['retrieve', END])
      .addEdge('retrieve', 'grade')
      .addConditionalEdges('grade', (s) => (s.route ? END : 'improve'), ['improve', END])
      .addEdge('improve', 'retrieve')
      .compile();
  }
}
