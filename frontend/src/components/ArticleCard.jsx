import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Eye, ArrowRight, Clock } from 'lucide-react';
import { getMediaUrl } from '../api/publicServices';
import { useAutoTranslate } from '../hooks/useAutoTranslate';

export default function ArticleCard({ article }) {
  const { t } = useTranslation();
  const { tr } = useAutoTranslate(
    [article?.title, article?.summary, article?.category_name],
    [article?.author_name]
  );

  return (
    <article className="article-card">
      <Link to={`/articles/${article.slug}`} className="article-thumb-wrap">
        <img
          src={article.thumbnail ? getMediaUrl(article.thumbnail) : 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80'}
          alt={tr(article.title)}
          className="article-thumb"
          loading="lazy"
        />
      </Link>
      <div className="article-content">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
          <span className="article-badge">{tr(article.category_name)}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            <Clock size={13} />
            <span>5 {t('featured.min_read')}</span>
          </div>
        </div>

        <Link to={`/articles/${article.slug}`}>
          <h3 className="article-title">{tr(article.title)}</h3>
        </Link>
        <p className="article-summary">{tr(article.summary)}</p>

        <div className="article-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Eye size={14} />
            <span>{article.views_count || 0} {t('featured.views', 'views')}</span>
          </div>
          <Link
            to={`/articles/${article.slug}`}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              color: 'var(--primary)',
              fontWeight: 700,
            }}
          >
            <span>{t('featured.read_more')}</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}
