import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, ArrowRight } from 'lucide-react';

export default function SuggestedServiceCard({ service }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  if (!service) return null;

  const formattedPrice = service.price
    ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(service.price)
    : 'Liên hệ';

  const defaultThumbnail =
    'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=600&q=80';

  const handleClick = () => {
    if (service.id) {
      navigate(`/services/${service.id}`);
    }
  };

  return (
    <div
      className="suggested-service-card"
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter') handleClick();
      }}
      style={{ cursor: 'pointer' }}
      title={`Xem chi tiết: ${service.title}`}
    >
      <div className="service-card-thumb-wrap">
        <img
          src={service.thumbnail_url || defaultThumbnail}
          alt={service.title}
          className="service-card-thumb"
          loading="lazy"
          onError={(e) => {
            e.target.onerror = null;
            e.target.src = defaultThumbnail;
          }}
        />
      </div>
      <div className="service-card-body">
        <h4 className="service-card-title" title={service.title}>
          {service.title}
        </h4>
        <div className="service-card-price">
          <span>{formattedPrice}</span>
          <span className="service-book-btn">
            {t('chat.view_detail', 'Xem ngay')} <ArrowRight size={12} style={{ display: 'inline', marginLeft: '2px' }} />
          </span>
        </div>
      </div>
    </div>
  );
}
