const navigation = [
  { id: 'inicio', label: 'Inicio', icon: '⌂' },
  { id: 'inventario', label: 'Inventario', icon: '▦', group: 'Productos' },
  { id: 'movimientos', label: 'Movimientos', icon: '↔', group: 'Productos' },
  { id: 'ventas', label: 'Ventas', icon: '▱' },
  { id: 'cuentas', label: 'Ctas. por cobrar', icon: '▤' },
  { id: 'reportes', label: 'Reportes', icon: '▥' },
  { id: 'ajustes', label: 'Ajustes', icon: '⚙' },
];

export default function Sidebar({ activeSection, onNavigate, open, onClose, businessName, logoData }) {
  return (
    <>
      {open && <button className="sidebar-backdrop" aria-label="Cerrar menú" onClick={onClose} />}
      <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <img className="brand-logo" src={logoData || '/images/logo.png'} alt="" />
          <strong>{businessName}</strong>
          <button className="icon-button mobile-close" type="button" aria-label="Cerrar menú" onClick={onClose}>×</button>
        </div>
        <nav className="sidebar-nav" aria-label="Navegación principal">
          <span className="nav-caption">MENÚ PRINCIPAL</span>
          {navigation.map((item) => (
            <div key={item.id}>
              {item.group && (item.id === 'inventario') && <span className="nav-caption nav-group-caption">{item.group}</span>}
              <button
                type="button"
                className={`nav-item ${activeSection === item.id ? 'nav-item-active' : ''} ${item.group ? 'nav-item-sub' : ''}`}
                aria-current={activeSection === item.id ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
              >
                <span className="nav-icon" aria-hidden="true">{item.icon}</span>
                {item.label}
              </button>
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">Hecho con 💚 · Julian Herrera</div>
      </aside>
    </>
  );
}
