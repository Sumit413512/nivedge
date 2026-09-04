import styles from "./trust-primitives.module.css";

export interface AuditTimelineEvent {
  id: string;
  actorLabel: string;
  action: string;
  resourceLabel: string;
  resourceVersion?: string;
  timestamp: string;
  reason?: string;
}

export interface AuditEventTimelineProps {
  events: readonly AuditTimelineEvent[];
}

export function AuditEventTimeline({ events }: AuditEventTimelineProps) {
  return (
    <section className={styles.panel} aria-label="Audit event timeline">
      <div className={styles.head}><div><p className={styles.eyebrow}>Audit trail</p><h3 className={styles.title}>Recorded business events</h3></div></div>
      {events.length ? (
        <ol className={styles.timeline}>
          {events.map((event) => (
            <li className={styles.timelineItem} key={event.id}>
              <div className={styles.timelineMeta}><time dateTime={event.timestamp}>{event.timestamp}</time></div>
              <div className={styles.timelineBody}>
                <p className={styles.timelineAction}>{event.action}</p>
                <p className={styles.timelineDetail}>Actor: {event.actorLabel} · Resource: {event.resourceLabel}{event.resourceVersion ? ` · Version: ${event.resourceVersion}` : ""}</p>
                {event.reason ? <p className={styles.timelineDetail}>Reason: {event.reason}</p> : null}
              </div>
            </li>
          ))}
        </ol>
      ) : <p className={styles.empty}>No auditable business events are available for this view.</p>}
    </section>
  );
}
