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

  const { t } = useTranslation();
  const [categories, setCategories] = useState([]);
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const [cats, arts] = await Promise.all([
          handbookAPI.getCategories(),
          handbookAPI.getArticles({
            category: slug || undefined,
            search: searchKeyword || undefined,
          }),
        ]);
        setCategories(cats);
        setArticles(arts);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [slug, searchKeyword]);

  const currentCategory = categories.find((c) => c.slug === slug);

  return (
    <div className="container section-py animate-fade-in">
      {/* Header */}
      <div style={{ marginBottom: '2.5rem' }}>
        <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-secondary)', marginBottom: '1rem', fontSize: '0.9rem' }}>
          <ArrowLeft size={16} />
          <span>Quay lại trang chủ</span>
        </Link>
        <h1 style={{ fontSize: '2.4rem' }}>
          {currentCategory ? currentCategory.name : searchKeyword ? `Kết quả tìm kiếm cho "${searchKeyword}"` : 'Tất cả cẩm nang hướng dẫn'}
        </h1>
        {currentCategory && (
          <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', marginTop: '0.4rem' }}>
            {currentCategory.description}
          </p>
        )}
      </div>

      {/* Category Pills Filter */}
      <div style={{ display: 'flex', gap: '0.75rem', overflowX: 'auto', paddingBottom: '1.5rem', marginBottom: '2rem' }}>
        <Link
          to="/categories"
          className={`btn ${!slug ? 'btn-primary' : 'btn-outline'}`}
          style={{ borderRadius: 'var(--radius-full)', padding: '0.45rem 1.15rem' }}
        >
          Tất cả
        </Link>
        {categories.map((c) => (
          <Link
            key={c.slug}
            to={`/categories/${c.slug}`}
            className={`btn ${slug === c.slug ? 'btn-primary' : 'btn-outline'}`}
            style={{ borderRadius: 'var(--radius-full)', padding: '0.45rem 1.15rem', whiteSpace: 'nowrap' }}
          >
            {c.name}
          </Link>
        ))}
      </div>

      {/* Articles Grid */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '4rem 0', color: 'var(--text-muted)' }}>
          <p>Đang tải bài viết...</p>
        </div>
      ) : articles.length > 0 ? (
        <div className="grid-articles">
          {articles.map((art) => (
            <ArticleCard key={art.id || art.slug} article={art} />
          ))}
        </div>
      ) : (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
          <Search size={40} style={{ color: 'var(--text-muted)', marginBottom: '1rem' }} />
          <h3>Không tìm thấy bài viết nào</h3>
          <p style={{ color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
            Hãy thử tìm kiếm từ khóa khác hoặc duyệt danh mục khác.
          </p>
        </div>
      )}
    </div>
  );
}
