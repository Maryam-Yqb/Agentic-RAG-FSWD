import React, { useState } from "react";
import useAsync from "../hooks/useAsync.js";
import { Badge, card, EmptyState, ErrorMessage, Loading, Page, secondaryButton } from "../components/ui.jsx";
import { AuditLogIcon } from "../components/Icons.jsx";
import * as api from "../api/client.js";

const PAGE_SIZE = 20;
const TONES = { create: "emerald", update: "amber", delete: "red" };

export default function ActivityLog() {
  const [offset, setOffset] = useState(0);
  const { data, loading, error, reload } = useAsync(
    () => api.listAuditLogs({ limit: PAGE_SIZE, offset }),
    [offset]
  );

  return (
    <Page
      title="Audit Log"
      subtitle="Server-side trail of create, update, and delete actions."
      actions={<button onClick={reload} className={secondaryButton}>Refresh</button>}
    >
      {loading && <Loading />}
      {error && <ErrorMessage message={error} onRetry={reload} />}
      {data?.total === 0 && (
        <EmptyState
          icon={<AuditLogIcon size={20} />}
          title="No activity recorded yet"
          description="Actions performed by users will appear here."
        />
      )}
      {data && data.total > 0 && (
        <>
          <div className={`${card} overflow-x-auto p-0`}>
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="border-b border-neutral-800 bg-neutral-900/90 text-xs uppercase tracking-wider text-neutral-400">
                <tr>
                  {["When", "Who", "Action", "Record", "Details"].map((h) => (
                    <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {data.items.map((e) => (
                  <tr key={e.id} className="hover:bg-neutral-800/30">
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-300">
                      {new Date(e.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-medium text-neutral-200">{e.actor}</td>
                    <td className="px-4 py-3">
                      <Badge tone={TONES[e.action] || "neutral"}>{e.action}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-300">
                      {e.entity_type} #{e.entity_id}
                    </td>
                    <td className="break-all px-4 py-3 text-neutral-400">{e.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between text-sm text-neutral-400">
            <button className={secondaryButton} disabled={offset === 0} onClick={() => setOffset(offset - PAGE_SIZE)}>
              Newer
            </button>
            <span>{offset + 1}–{offset + data.items.length} of {data.total}</span>
            <button
              className={secondaryButton}
              disabled={offset + PAGE_SIZE >= data.total}
              onClick={() => setOffset(offset + PAGE_SIZE)}
            >
              Older
            </button>
          </div>
        </>
      )}
    </Page>
  );
}
