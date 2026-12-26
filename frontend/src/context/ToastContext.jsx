import React, { createContext, useCallback, useContext, useState } from "react";

const ToastContext = createContext(null);
let nextId = 0;

/** Short success and error messages that any screen can show. */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const show = useCallback((message, type = "success") => {
    const id = ++nextId;
    setToasts((all) => [...all, { id, message, type }]);
    setTimeout(() => setToasts((all) => all.filter((t) => t.id !== id)), 4000);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.type === "error" ? "alert" : "status"}
            className={`rounded-lg border px-4 py-2 text-sm shadow-lg ${
              t.type === "error"
                ? "border-red-800 bg-red-950 text-red-200"
                : "border-emerald-800 bg-emerald-950 text-emerald-200"
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
