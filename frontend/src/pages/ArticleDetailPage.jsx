import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Clock, Eye, Share2, Bookmark, CheckCircle2 } from 'lucide-react';
import { handbookAPI } from '../api/handbook';

export default function ArticleDetailPage() {
  const { slug } = useParams();
  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function loadArticle() {
      try {
        const data = await handbookAPI.getArticleDetail(slug);
        setArticle(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadArticle();
  }, [slug]);

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="container section-py" style={{ textAlign: 'center' }}>
        <p>Đang tải bài viết...</p>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="container section-py" style={{ textAlign: 'center' }}>
        <h2>Không tìm thấy bài viết</h2>
        <Link to="/" className="btn btn-primary" style={{ marginTop: '1rem' }}>Về trang chủ</Link>
      </div>
    );
  }

  return (
    <article className="container section-py animate-fade-in" style={{ maxWidth: '860px' }}>
      {/* Back button */}
      <Link
        to="/categories"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
          color: 'var(--text-secondary)',
          marginBottom: '1.5rem',
          fontSize: '0.9rem',
        }}
      >
        <ArrowLeft size={16} />
        <span>Tất cả cẩm nang</span>
      </Link>

      {/* Title & Metadata */}
      <span className="article-badge" style={{ marginBottom: '1rem' }}>
        {article.category_name || article.category?.name}
      </span>
      <h1 style={{ fontSize: 'clamp(2rem, 4vw, 2.8rem)', marginBottom: '1.25rem', lineHeight: 1.25 }}>
        {article.title}
      </h1>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingBottom: '1.5rem',
          borderBottom: '1px solid var(--border-color)',
          marginBottom: '2rem',
          color: 'var(--text-secondary)',
          fontSize: '0.9rem',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Clock size={15} />
            <span>5 phút đọc</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Eye size={15} />
            <span>{article.views_count} lượt xem</span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button onClick={handleShare} className="btn btn-outline" style={{ padding: '0.4rem 0.85rem', fontSize: '0.85rem' }}>
            {copied ? <CheckCircle2 size={15} color="var(--primary)" /> : <Share2 size={15} />}
            <span>{copied ? 'Đã sao chép link' : 'Chia sẻ'}</span>
          </button>
        </div>
      </div>

      {/* Featured Image */}
      {article.thumbnail && (
        <img
          src={article.thumbnail}
          alt={article.title}
          style={{ width: '100%', height: '420px', objectFit: 'cover', borderRadius: 'var(--radius-lg)', marginBottom: '2.5rem' }}
        />
      )}

      {/* Summary Box */}
      {article.summary && (
        <div
          className="glass-panel"
          style={{
            padding: '1.5rem',
            borderLeft: '4px solid var(--primary)',
            fontSize: '1.1rem',
            fontStyle: 'italic',
            color: 'var(--text-secondary)',
            marginBottom: '2rem',
          }}
        >
          {article.summary}
        </div>
      )}

      {/* Article Content */}
      <div
        style={{
          fontSize: '1.12rem',
          lineHeight: 1.8,
          color: 'var(--text-primary)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.5rem',
        }}
      >
        <p>{article.content}</p>
        
        <div className="glass-panel" style={{ padding: '1.5rem', marginTop: '1rem' }}>
          <h3 style={{ fontSize: '1.25rem', marginBottom: '0.75rem', color: 'var(--primary)' }}>
            💡 Mẹo hữu ích cho người nước ngoài:
          </h3>
          <ul style={{ paddingLeft: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <li>Luôn lưu bản sao điện tử (PDF/Photo) của Hộ chiếu & Thị thực trên điện thoại.</li>
            <li>Đăng ký dịch vụ ngân hàng số hoặc ứng dụng ví điện tử hỗ trợ thẻ quốc tế để thanh toán tiện lợi.</li>
            <li>Khi gặp khó khăn về ngôn ngữ, hãy dùng Google Dịch hoặc liên hệ đường dây nóng hỗ trợ du khách.</li>
          </ul>
        </div>
      </div>
    </article>
  );
}
