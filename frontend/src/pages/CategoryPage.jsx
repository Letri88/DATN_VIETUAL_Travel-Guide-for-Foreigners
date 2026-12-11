import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Search } from 'lucide-react';
import ArticleCard from '../components/ArticleCard';
import { handbookAPI } from '../api/handbook';
import { useAutoTranslate } from '../hooks/useAutoTranslate';

export default function CategoryPage() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const searchKeyword = searchParams.get('search') || '';
  const { t, i18n } = useTranslation();

  const [categories, setCategories] = useState([]);
  const [articles, setArticles] = useState([]);
  const [activeCategory, setActiveCategory] = useState(null);
  const [loading, setLoading] = useState(true);

  const { tr } = useAutoTranslate([
    activeCategory?.name,
    activeCategory?.description,
    ...categories.flatMap((c) => [c.name, c.description]),
  ]);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const cats = await handbookAPI.getCategories(i18n.language);
        setCategories(cats);

        const currentCat = cats.find((c) => c.slug === slug) || cats[0];
        setActiveCategory(currentCat);

        const targetSlug = slug || currentCat?.slug;
        const arts = await handbookAPI.getArticles({
          category: targetSlug,
          search: searchKeyword,
          lang: i18n.language,
        });
        setArticles(arts);
      } catch (err) {
        console.error('Failed to load category articles', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [slug, searchKeyword, i18n.language]);

  return (
    <div>
      {/* Subpage White & Soft Sky-Blue Banner */}
      <section className="wt-page-banner">
        <div className="container">
          <Link
            to="/"
            className="btn btn-outline"
            style={{ padding: '0.4rem 0.9rem', fontSize: '0.84rem', marginBottom: '1.25rem', backgroundColor: '#ffffff' }}
          >
            <ArrowLeft size={15} />
            <span>{t('nav.home')}</span>
          </Link>

          <h1 style={{ fontSize: 'clamp(1.9rem, 3.8vw, 2.6rem)', fontWeight: 800, color: 'var(--heading-color)', marginBottom: '0.65rem' }}>
            {activeCategory ? tr(activeCategory.name) : t('nav.handbook')}
          </h1>
          <p style={{ fontSize: '1.05rem', color: 'var(--text-secondary)', maxWidth: '720px', lineHeight: 1.6, margin: 0 }}>
            {tr(activeCategory?.description)}
          </p>
        </div>
      </section>

      <div className="section" style={{ paddingTop: '2.5rem' }}>
        <div className="container">
          {/* Category Tabs */}
          <div style={{ display: 'flex', gap: '0.6rem', overflowX: 'auto', paddingBottom: '1rem', marginBottom: '2.25rem' }}>
            {categories.map((cat) => (
              <Link
                key={cat.id || cat.slug}
                to={`/categories/${cat.slug}`}
                className={`btn ${cat.slug === (slug || activeCategory?.slug) ? 'btn-primary' : 'btn-outline'}`}
                style={{ padding: '0.5rem 1.15rem', whiteSpace: 'nowrap', fontSize: '0.92rem' }}
              >
                {tr(cat.name)}
              </Link>
            ))}
          </div>

          {/* Articles Grid */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: '4rem 0', color: 'var(--text-muted)' }}>
              {t('common.loading', 'Đang tải dữ liệu...')}
            </div>
          ) : articles.length > 0 ? (
            <div className="grid-articles">
              {articles.map((article) => (
                <ArticleCard key={article.id || article.slug} article={article} />
              ))}
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '4rem 2rem', background: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)' }}>
              <Search size={40} color="var(--text-muted)" style={{ margin: '0 auto 12px auto' }} />
              <h3 style={{ color: 'var(--text-primary)', fontSize: '1.2rem', marginBottom: '0.5rem' }}>{t('handbook.no_articles_title', 'Không tìm thấy bài viết phù hợp')}</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>{t('handbook.no_articles_desc', 'Vui lòng thử tìm kiếm với từ khóa khác hoặc chuyển sang danh mục khác.')}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
