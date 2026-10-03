import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Filter, ArrowLeft, Search } from 'lucide-react';
import ArticleCard from '../components/ArticleCard';
import { handbookAPI } from '../api/handbook';

export default function CategoryPage() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const searchKeyword = searchParams.get('search') || '';
  const { t, i18n } = useTranslation();

  const [categories, setCategories] = useState([]);
  const [articles, setArticles] = useState([]);
  const [activeCategory, setActiveCategory] = useState(null);
  const [loading, setLoading] = useState(true);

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
    <div className="section">
      <div className="container">
        {/* Category Header */}
        <div style={{ marginBottom: '2.5rem' }}>
          <Link to="/" className="btn btn-outline" style={{ display: 'inline-flex', padding: '0.4rem 0.8rem', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
            <ArrowLeft size={16} />
            <span>{t('nav.home')}</span>
          </Link>

          <h1 style={{ fontSize: '2.2rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '0.75rem' }}>
            {activeCategory ? activeCategory.name : t('nav.handbook')}
          </h1>
          <p style={{ fontSize: '1.1rem', color: 'var(--text-secondary)', maxWidth: '750px', lineHeight: 1.6 }}>
            {activeCategory?.description}
          </p>
        </div>

        {/* Category Tabs */}
        <div style={{ display: 'flex', gap: '0.6rem', overflowX: 'auto', paddingBottom: '1rem', marginBottom: '2.5rem' }}>
          {categories.map((cat) => (
            <Link
              key={cat.id || cat.slug}
              to={`/categories/${cat.slug}`}
              className={`btn ${cat.slug === slug ? 'btn-primary' : 'btn-outline'}`}
              style={{ padding: '0.5rem 1.1rem', whiteSpace: 'nowrap', fontSize: '0.92rem' }}
            >
              {cat.name}
            </Link>
          ))}
        </div>

        {/* Articles Grid */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '4rem 0', color: 'var(--text-muted)' }}>
            Đang tải dữ liệu...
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
            <h3 style={{ color: 'var(--text-primary)', fontSize: '1.2rem', marginBottom: '0.5rem' }}>Không tìm thấy bài viết phù hợp</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>Vui lòng thử tìm kiếm với từ khóa khác hoặc chuyển sang danh mục khác.</p>
          </div>
        )}
      </div>
    </div>
  );
}
