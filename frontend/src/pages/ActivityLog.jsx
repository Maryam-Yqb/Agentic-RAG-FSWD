import React, { useState } from "react";
import useAsync from "../hooks/useAsync.js";
import { card, ErrorMessage, Loading, Page, secondaryButton } from "../components/ui.jsx";
import * as api from "../api/client.js";

const PAGE_SIZE = 20;
const COLORS = { create: "text-emerald-300", update: "text-amber-300", delete: "text-red-300" };

export default function ActivityLog() {
  const [offset, setOffset] = useState(0);
  const { data, loading, error, reload } = useAsync(
    () => api.listAuditLogs({ limit: PAGE_SIZE, offset }),
    [offset]
  );

  return (
    <Page title="Activity log" actions={<button onClick={reload} className={secondaryButton}>Refresh</button>}>
      {loading && <Loading />}
      {error && <ErrorMessage message={error} onRetry={reload} />}
      {data?.total === 0 && <p className="text-sm text-neutral-500">Nothing has been recorded yet.</p>}
      {data && data.total > 0 && (
        <>
          <div className={`${card} overflow-x-auto`}>
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="text-neutral-400">
                <tr>
                  {["When", "Who", "Action", "Record", "Details"].map((h) => (
                    <th key={h} scope="col" className="py-2 pr-4 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800">
                {data.items.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap py-2 pr-4">{new Date(e.created_at).toLocaleString()}</td>
                    <td className="py-2 pr-4">{e.actor}</td>
                    <td className={`py-2 pr-4 ${COLORS[e.action]}`}>{e.action}</td>
                    <td className="whitespace-nowrap py-2 pr-4">{e.entity_type} #{e.entity_id}</td>
                    <td className="break-all py-2">{e.details}</td>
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
            <button className={secondaryButton} disabled={offset + PAGE_SIZE >= data.total}
              onClick={() => setOffset(offset + PAGE_SIZE)}>
              Older
            </button>
          </div>
        </>
      )}
    </Page>
  );
}
