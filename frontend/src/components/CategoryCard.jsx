import React from 'react';
import { Link } from 'react-router-dom';
import { FileText, Utensils, Navigation, Home, ShieldAlert, ArrowUpRight, Compass } from 'lucide-react';
import { useAutoTranslate } from '../hooks/useAutoTranslate';

const ICON_MAP = {
  FileText: FileText,
  Utensils: Utensils,
  Navigation: Navigation,
  Home: Home,
  ShieldAlert: ShieldAlert,
};

export default function CategoryCard({ category }) {
  const IconComponent = ICON_MAP[category.icon] || Compass;
  const { tr } = useAutoTranslate([category?.name, category?.description]);

  return (
    <Link to={`/categories/${category.slug}`} className="category-card">
      <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div className="category-icon">
          <IconComponent size={26} />
        </div>
        <div style={{ color: 'var(--text-muted)' }}>
          <ArrowUpRight size={20} />
        </div>
      </div>
      <div>
        <h3 className="category-title">{tr(category.name)}</h3>
        <p className="category-desc" style={{ marginTop: '0.4rem' }}>
          {tr(category.description)}
        </p>
      </div>
    </Link>
  );
}
