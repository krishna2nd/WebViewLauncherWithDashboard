import { useEffect } from 'react';
import { useUi } from '../store/ui';

function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 4000);
    return () => clearTimeout(timer);
  }, [onClose]);
  return (
    <div className="toast" role="status">
      {message}
    </div>
  );
}

export function Toasts() {
  const toasts = useUi((state) => state.toasts);
  return (
    <div className="toasts">
      {toasts.map((message, index) => (
        <Toast key={`${message}-${index}`} message={message} onClose={() => useUi.getState().dismissToast(index)} />
      ))}
    </div>
  );
}
