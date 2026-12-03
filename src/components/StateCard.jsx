export default function StateCard({ label, value, detail, tone, icon }) {
  return (
    <article className={`panel kpi-card kpi-card-${tone}`}>
      <div className="kpi-top">
        <span>{label}</span>
        <span className={`kpi-icon kpi-icon-${tone}`} aria-hidden="true">{icon}</span>
      </div>
      <strong className="kpi-value">{value}</strong>
      {detail && <p className="kpi-detail">{detail}</p>}
    </article>
  );
}
