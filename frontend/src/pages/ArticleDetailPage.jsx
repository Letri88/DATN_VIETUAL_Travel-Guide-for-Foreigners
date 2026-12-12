import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Clock, Eye, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { handbookAPI } from '../api/handbook';
import { getMediaUrl } from '../api/publicServices';
import { splitTextParagraphs, useAutoTranslate } from '../hooks/useAutoTranslate';

export default function ArticleDetailPage() {
  const { slug } = useParams();
  const { t } = useTranslation();
  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);

  const articleTexts = article
    ? [
        article.title,
        article.summary,
        article.category?.name || article.category_name,
        ...splitTextParagraphs(article.content),
      ]
    : [];

  const { tr, trLong, isTranslating } = useAutoTranslate(articleTexts, [article?.author_name]);

  useEffect(() => {
    let isMounted = true;
    async function loadArticle() {
      setLoading(true);
      try {
        const data = await handbookAPI.getArticleDetail(slug, 'vi');
        if (isMounted) setArticle(data);
      } catch (err) {
        console.error('Failed to load article detail', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadArticle();
    return () => { isMounted = false; };
  }, [slug]);

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      toast.success(t('handbook.link_copied', 'Đã sao chép liên kết bài viết!'));
    }
  };

  if (loading) {
    return (
      <div className="section container" style={{ textAlign: 'center', padding: '5rem 0' }}>
        <p style={{ color: 'var(--text-muted)' }}>{t('handbook.loading_article', 'Đang tải bài viết...')}</p>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="section container" style={{ textAlign: 'center', padding: '5rem 0' }}>
        <h2>{t('handbook.article_not_found', 'Không tìm thấy bài viết')}</h2>
        <Link to="/" className="btn btn-primary" style={{ marginTop: '1rem' }}>{t('not_found.go_home', 'Về Trang chủ')}</Link>
      </div>
    );
  }

  return (
    <div className="section">
      <div className="container" style={{ maxWidth: '820px' }}>
        <Link to={`/categories/${article.category?.slug || article.category_slug || ''}`} className="btn btn-outline" style={{ display: 'inline-flex', padding: '0.4rem 0.8rem', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
          <ArrowLeft size={16} />
          <span>{tr(article.category?.name || article.category_name)}</span>
        </Link>

        <h1 style={{ fontSize: 'clamp(1.8rem, 4vw, 2.6rem)', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.3, marginBottom: '1.25rem' }}>
          {tr(article.title)}
        </h1>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', marginBottom: '2rem', color: 'var(--text-muted)', fontSize: '0.9rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
            {article.author_name && (
              <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                {article.author_name}
              </span>
            )}
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Clock size={16} /> 5 {t('featured.min_read')}
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Eye size={16} /> {article.views_count || 0} {t('featured.views')}
            </span>
            {isTranslating && (
              <span style={{
                padding: '2px 10px',
                borderRadius: '999px',
                backgroundColor: 'var(--primary-light)',
                color: 'var(--primary)',
                fontSize: '0.78rem',
                fontWeight: 700,
              }}>
                {t('common.translating', 'Đang chuyển ngữ...')}
              </span>
            )}
          </div>

          <button onClick={handleShare} className="btn btn-outline" style={{ padding: '0.35rem 0.75rem', fontSize: '0.85rem' }}>
            <Share2 size={15} />
            <span>{t('handbook.share', 'Chia sẻ')}</span>
          </button>
        </div>

        {article.thumbnail && (
          <img
            src={getMediaUrl(article.thumbnail)}
            alt={tr(article.title)}
            style={{ width: '100%', maxHeight: '420px', objectFit: 'cover', borderRadius: 'var(--radius-lg)', marginBottom: '2rem', boxShadow: 'var(--shadow-md)' }}
          />
        )}

        {article.summary && (
          <div style={{ background: 'var(--primary-light)', borderLeft: '4px solid var(--primary)', padding: '1.25rem 1.5rem', borderRadius: '0 var(--radius-md) var(--radius-md) 0', marginBottom: '2rem', fontSize: '1.05rem', lineHeight: 1.6, color: 'var(--text-primary)', fontWeight: 500 }}>
            {tr(article.summary)}
          </div>
        )}

        <div style={{ fontSize: '1.1rem', lineHeight: 1.8, color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
          {trLong(article.content)}
        </div>
      </div>
    </div>
  );
}
