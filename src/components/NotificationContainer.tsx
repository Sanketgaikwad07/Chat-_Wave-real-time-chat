import { useNotification } from '../contexts/NotificationContext';

export default function NotificationContainer() {
     const { notifications, dismiss } = useNotification();

     if (notifications.length === 0) return null;

     return (
          <div className="notification-container" role="region" aria-label="Notifications">
               {notifications.map(n => (
                    <div
                         key={n.id}
                         className="notification"
                         onClick={() => { n.onClick?.(); dismiss(n.id); }}
                    >
                         <div className="notification-icon">{n.icon || '💬'}</div>
                         <div className="notification-content">
                              <div className="notification-title">{n.title}</div>
                              <div className="notification-text">{n.text}</div>
                         </div>
                         <button
                              className="notification-close"
                              onClick={e => { e.stopPropagation(); dismiss(n.id); }}
                              aria-label="Dismiss"
                         >
                              ✕
                         </button>
                    </div>
               ))}
          </div>
     );
}
