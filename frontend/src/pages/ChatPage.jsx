import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Send,
  Copy,
  Check,
  Plus,
  Bot,
  User as UserIcon,
  MessageSquare,
  Sparkles,
  AlertTriangle,
  Menu,
  X,
  Compass,
  FileText,
  Home,
  Car,
  Wifi,
  Briefcase,
  LogIn,
  Info,
  Trash2
} from 'lucide-react';
import { sendChatMessage, fetchChatHistory, fetchChatDetail, deleteChatConversation } from '../api/chat';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import notify from '../utils/notify';
import SuggestedServiceCard from '../components/SuggestedServiceCard';
import { SUPPORTED_LANGUAGES } from '../i18n';


function FormattedMessage({ content }) {
  if (!content) return null;

  const lines = content.split('\n');

  const renderInline = (text) => {
    const parts = [];
    let lastIdx = 0;
    const regex = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|`[^`]+`|https?:\/\/[^\s)]+)/g;
    let match;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIdx) {
        parts.push(text.substring(lastIdx, match.index));
      }
      const token = match[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        parts.push(<strong key={match.index} style={{ fontWeight: 700, color: 'var(--text-main)' }}>{token.slice(2, -2)}</strong>);
      } else if (token.startsWith('`') && token.endsWith('`')) {
        parts.push(<code key={match.index} style={{ background: 'rgba(0,0,0,0.06)', padding: '2px 4px', borderRadius: '4px', fontSize: '0.9em' }}>{token.slice(1, -1)}</code>);
      } else if (token.startsWith('[') && token.includes('](')) {
        const linkText = token.substring(1, token.indexOf(']('));
        const linkUrl = token.substring(token.indexOf('](') + 2, token.length - 1);
        parts.push(
          <a key={match.index} href={linkUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary)', textDecoration: 'underline', fontWeight: 600 }}>
            {linkText}
          </a>
        );
      } else if (token.startsWith('http')) {
        parts.push(
          <a key={match.index} href={token} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary)', textDecoration: 'underline', fontWeight: 600 }}>
            {token}
          </a>
        );
      }
      lastIdx = regex.lastIndex;
    }
    if (lastIdx < text.length) {
      parts.push(text.substring(lastIdx));
    }
    return parts.length > 0 ? parts : text;
  };

  return (
    <div className="formatted-msg-content">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} style={{ height: '0.4rem' }} />;
        }
        if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
          return (
            <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.45rem', margin: '0.2rem 0' }}>
              <span style={{ color: 'var(--primary)', fontWeight: 800, lineHeight: 1.4 }}>•</span>
              <div style={{ flex: 1 }}>{renderInline(trimmed.substring(2))}</div>
            </div>
          );
        }
        const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.4rem', margin: '0.2rem 0' }}>
              <span style={{ color: 'var(--primary)', fontWeight: 700, minWidth: '1.2rem' }}>{numMatch[1]}.</span>
              <div style={{ flex: 1 }}>{renderInline(numMatch[2])}</div>
            </div>
          );
        }
        if (trimmed.startsWith('### ')) {
          return <h4 key={idx} style={{ margin: '0.5rem 0 0.2rem 0', fontWeight: 700, fontSize: '0.96rem' }}>{renderInline(trimmed.substring(4))}</h4>;
        }
        if (trimmed.startsWith('## ')) {
          return <h3 key={idx} style={{ margin: '0.6rem 0 0.3rem 0', fontWeight: 800, fontSize: '1.02rem' }}>{renderInline(trimmed.substring(3))}</h3>;
        }
        return <p key={idx} style={{ margin: '0.2rem 0' }}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

export default function ChatPage() {
  const { t, i18n } = useTranslation();
  const { user, isAuthenticated } = useAuth();
  const dialog = useDialog();
  const navigate = useNavigate();
  const location = useLocation();

  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  // Lấy thông tin cờ và tên của ngôn ngữ hiện tại
  const currentLangObj = SUPPORTED_LANGUAGES.find(
    (l) => l.code === i18n.language || i18n.language.startsWith(l.code)
  ) || SUPPORTED_LANGUAGES[0];

  // Danh sách câu hỏi gợi ý nhanh theo ngôn ngữ đang chọn
  const quickPrompts = [
    {
      icon: <FileText size={14} />,
      text: t('chat.prompt_visa_text'),
      label: t('chat.prompt_visa_label'),
    },
    {
      icon: <Home size={14} />,
      text: t('chat.prompt_residence_text'),
      label: t('chat.prompt_residence_label'),
    },
    {
      icon: <Compass size={14} />,
      text: t('chat.prompt_tour_text'),
      label: t('chat.prompt_tour_label'),
    },
    {
      icon: <Car size={14} />,
      text: t('chat.prompt_vehicle_text'),
      label: t('chat.prompt_vehicle_label'),
    },
    {
      icon: <Wifi size={14} />,
      text: t('chat.prompt_sim_text'),
      label: t('chat.prompt_sim_label'),
    },
    {
      icon: <Briefcase size={14} />,
      text: t('chat.prompt_job_text'),
      label: t('chat.prompt_job_label'),
    },
  ];

  // Cuộn xuống tin nhắn mới nhất
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Nạp danh sách lịch sử hội thoại nếu đã đăng nhập
  const loadHistory = async () => {
    if (!isAuthenticated) return;
    setHistoryLoading(true);
    try {
      const res = await fetchChatHistory();
      if (res && res.data) {
        setConversations(res.data);
      }
    } catch (err) {
      console.error('Lỗi tải lịch sử chat:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadHistory();
    } else {
      setConversations([]);
    }
  }, [isAuthenticated]);

  // Chọn 1 hội thoại từ danh sách
  const handleSelectConversation = async (convId) => {
    if (activeConversationId === convId) return;
    setActiveConversationId(convId);
    setIsLoading(true);
    setIsSidebarOpen(false);

    try {
      const res = await fetchChatDetail(convId);
      if (res && res.data && res.data.messages) {
        setMessages(res.data.messages);
      }
    } catch (err) {
      toast.error(t('chat.load_error_toast'));
    } finally {
      setIsLoading(false);
    }
  };

  // Bắt đầu phiên hội thoại mới
  const handleCopy = (id, text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success(t('chat.copied', 'Đã sao chép vào bộ nhớ tạm'));
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleNewChat = () => {
    setActiveConversationId(null);
    setMessages([]);
    setInputMessage('');
    setIsSidebarOpen(false);
  };

  // Xóa một phiên hội thoại
  const handleDeleteConversation = async (e, convId) => {
    e.stopPropagation();
    const confirmMsg = t('chat.confirm_delete_conv', 'Bạn có chắc chắn muốn xóa phiên hội thoại này không? Toàn bộ lịch sử tin nhắn trong phiên sẽ bị xóa vĩnh viễn.');
    const confirmed = await dialog.confirm({
      title: 'Xóa phiên hội thoại AI',
      message: confirmMsg,
      confirmText: 'Xóa hội thoại',
      cancelText: 'Hủy bỏ',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      await deleteChatConversation(convId);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConversationId === convId) {
        handleNewChat();
      }
      notify.success('Đã xóa hội thoại', t('chat.delete_conv_success', 'Phiên trò chuyện đã được xóa thành công.'));
    } catch (err) {
      console.error('Lỗi xóa hội thoại:', err);
      notify.error('Không thể xóa hội thoại', t('chat.delete_conv_error', 'Vui lòng thử lại.'));
    }
  };

  // Gửi tin nhắn
  const handleSend = async (customMessage = null) => {
    const textToSend = (typeof customMessage === 'string' ? customMessage : inputMessage).trim();
    if (!textToSend || isLoading) return;

    if (!isAuthenticated) {
      toast.info(t('chat.login_prompt_toast'));
      navigate('/login', { state: { from: location } });
      return;
    }

    if (textToSend.length > 1000) {
      toast.error(t('chat.max_length_toast'));
      return;
    }

    const optimisticUserMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: textToSend,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticUserMsg]);
    setInputMessage('');
    setIsLoading(true);

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    try {
      const res = await sendChatMessage({
        message: textToSend,
        conversation_id: activeConversationId,
        language: i18n.language,
      });

      const botReplyMsg = {
        id: `bot-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        suggested_services: res.suggested_services || [],
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, botReplyMsg]);

      if (!activeConversationId && res.conversation_id) {
        setActiveConversationId(res.conversation_id);
        loadHistory();
      }
    } catch (err) {
      console.error('Chat error:', err);
      let errorMsg = t('chat.system_busy_fallback');
      if (err.response?.status === 504) {
        errorMsg = t('chat.timeout_error');
      } else if (err.response?.data?.message) {
        errorMsg = err.response.data.message;
      }
      toast.error(errorMsg);

      setMessages((prev) => [
        ...prev,
        {
          id: `bot-err-${Date.now()}`,
          role: 'assistant',
          content: errorMsg,
          needs_review: true,
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleTextareaChange = (e) => {
    setInputMessage(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
  };

  return (
    <div className="chat-page-wrapper">
      <div className="chat-card">
        {/* Mobile Backdrop */}
        {isSidebarOpen && (
          <div
            onClick={() => setIsSidebarOpen(false)}
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.4)',
              zIndex: 15,
            }}
          />
        )}

        {/* Sidebar Lịch sử hội thoại */}
        <aside className={`chat-sidebar ${isSidebarOpen ? 'open' : ''}`}>
          <div className="chat-sidebar-header">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-main)' }}>
                {t('chat.conversations')}
              </span>
              <button
                className="btn-icon mobile-only"
                onClick={() => setIsSidebarOpen(false)}
                style={{ width: '28px', height: '28px' }}
              >
                <X size={16} />
              </button>
            </div>
            <button onClick={handleNewChat} className="chat-new-btn">
              <Plus size={16} />
              <span>{t('chat.new_chat')}</span>
            </button>
          </div>

          <div className="chat-history-list">
            {!isAuthenticated ? (
              <div style={{ padding: '1.5rem 1rem', textAlign: 'center' }}>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem', lineHeight: 1.4 }}>
                  {t('chat.login_to_save')}
                </p>
                <Link
                  to="/login"
                  state={{ from: location }}
                  className="btn btn-primary"
                  style={{ fontSize: '0.85rem', padding: '0.5rem 1rem', width: '100%', justifyContent: 'center' }}
                >
                  <LogIn size={15} />
                  <span>{t('chat.login_now')}</span>
                </Link>
              </div>
            ) : historyLoading ? (
              <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                {t('chat.loading_history')}
              </div>
            ) : conversations.length === 0 ? (
              <div style={{ padding: '1.5rem 1rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                {t('chat.empty_history')}
              </div>
            ) : (
              conversations.map((conv) => {
                const isActive = activeConversationId === conv.id;
                const formattedDate = new Date(conv.created_at).toLocaleDateString(i18n.language, {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <div
                    key={conv.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectConversation(conv.id)}
                    className={`chat-history-item ${isActive ? 'active' : ''}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        handleSelectConversation(conv.id);
                      }
                    }}
                  >
                    <MessageSquare size={16} style={{ marginTop: '2px', flexShrink: 0 }} />
                    <div className="chat-history-info">
                      <div className="chat-history-title">
                        {conv.summary || t('chat.new_chat')}
                      </div>
                      <div className="chat-history-date">{formattedDate}</div>
                    </div>
                    <button
                      type="button"
                      className="chat-history-delete-btn"
                      title={t('chat.delete_conversation', 'Xóa hội thoại')}
                      onClick={(e) => handleDeleteConversation(e, conv.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Khung Chat chính */}
        <section className="chat-main">
          {/* Header */}
          <header className="chat-header">
            <div className="chat-header-info">
              <button
                className="btn-icon mobile-only"
                onClick={() => setIsSidebarOpen(true)}
                style={{ marginRight: '0.35rem' }}
                title="Mở danh sách hội thoại"
              >
                <Menu size={18} />
              </button>
              <div className="chat-avatar-bot">
                <Bot size={22} />
              </div>
              <div>
                <div className="chat-header-title">
                  <span>{t('chat.title')}</span>
                  <Sparkles size={15} color="#f59e0b" />
                </div>
                <div className="chat-status-badge">
                  <span className="status-dot-pulse"></span>
                  <span>{t('chat.status_online')}</span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <span className="chat-lang-pill" title={`Ngôn ngữ: ${currentLangObj.name}`}>
                {currentLangObj.flag} {currentLangObj.code.toUpperCase()}
              </span>
              <button
                onClick={handleNewChat}
                className="btn btn-outline"
                style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem', gap: '0.35rem' }}
              >
                <Plus size={14} />
                <span>{t('chat.new_btn')}</span>
              </button>
            </div>
          </header>

          {/* Banner thông báo đăng nhập nếu là khách */}
          {!isAuthenticated && (
            <div
              style={{
                background: 'var(--primary-light)',
                color: 'var(--primary)',
                border: '1px solid rgba(13, 148, 136, 0.3)',
                padding: '0.65rem 1.25rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '0.86rem',
                fontWeight: 600,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Info size={16} />
                <span>{t('chat.guest_banner')}</span>
              </div>
              <Link
                to="/login"
                state={{ from: location }}
                className="btn btn-primary"
                style={{ padding: '0.3rem 0.85rem', fontSize: '0.8rem' }}
              >
                {t('chat.login_btn')}
              </Link>
            </div>
          )}

          {/* Vùng hiển thị tin nhắn */}
          <div className="chat-messages">
            {messages.length === 0 && (
              <div className="chat-welcome-card">
                <div className="chat-welcome-title">
                  {t('chat.welcome_title', { name: user?.username || '' })}
                </div>
                <p className="chat-welcome-desc">
                  {t('chat.welcome_desc')}
                </p>
                <div className="chat-chips-container">
                  {quickPrompts.map((prompt, idx) => (
                    <button
                      key={idx}
                      className="chat-chip"
                      onClick={() => handleSend(prompt.text)}
                    >
                      {prompt.icon}
                      <span>{prompt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const formattedTime = msg.created_at
                ? new Date(msg.created_at).toLocaleTimeString(i18n.language, {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '';

              return (
                <div key={msg.id} className={`chat-message-row ${isUser ? 'user' : 'assistant'}`}>
                  <div className={`chat-msg-avatar ${isUser ? 'user-avatar' : 'bot-avatar'}`}>
                    {isUser ? <UserIcon size={18} /> : <Bot size={18} />}
                  </div>
                  <div className="chat-bubble-container">
                    <div className="chat-bubble">
                      <FormattedMessage content={msg.content} />

                      {/* Nút sao chép nội dung câu trả lời của trợ lý AI */}
                      {!isUser && (
                        <div className="chat-bubble-actions">
                          <button
                            type="button"
                            className="chat-copy-btn"
                            onClick={() => handleCopy(msg.id, msg.content)}
                            title="Sao chép nội dung"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check size={13} color="#10b981" />
                                <span style={{ color: '#10b981' }}>{t('chat.copied', 'Đã chép')}</span>
                              </>
                            ) : (
                              <>
                                <Copy size={13} />
                                <span>{t('chat.copy_btn', 'Sao chép')}</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {/* Đánh dấu đối soát nếu rơi vào nhánh Fallback */}
                      {msg.needs_review && (
                        <div>
                          <span className="fallback-review-badge">
                            <AlertTriangle size={12} />
                            <span>{t('chat.review_badge')}</span>
                          </span>
                        </div>
                      )}

                      {/* Danh sách dịch vụ được AI gợi ý */}
                      {msg.suggested_services && msg.suggested_services.length > 0 && (
                        <div className="suggested-services-box">
                          <div className="suggested-services-label">
                            <Sparkles size={13} />
                            <span>{t('chat.suggested_label')}</span>
                          </div>
                          <div className="suggested-services-grid">
                            {msg.suggested_services.map((svc) => (
                              <SuggestedServiceCard key={svc.id} service={svc} />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                    {formattedTime && <span className="chat-time">{formattedTime}</span>}
                  </div>
                </div>
              );
            })}

            {/* Trạng thái đang sinh câu trả lời */}
            {isLoading && (
              <div className="chat-message-row assistant">
                <div className="chat-msg-avatar bot-avatar">
                  <Bot size={18} />
                </div>
                <div className="chat-bubble-container">
                  <div className="chat-bubble typing-bubble">
                    <span className="typing-dot"></span>
                    <span className="typing-dot"></span>
                    <span className="typing-dot"></span>
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Thanh gợi ý chủ đề nhanh khi đang trò chuyện */}
          {messages.length > 0 && (
            <div className="chat-quick-strip">
              {quickPrompts.map((p, idx) => (
                <button
                  key={idx}
                  className="quick-strip-pill"
                  onClick={() => handleSend(p.text)}
                  disabled={isLoading}
                  title={p.text}
                >
                  {p.icon}
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Ô nhập tin nhắn */}
          <footer className="chat-input-bar">
            <div className="chat-input-wrapper">
              <textarea
                ref={textareaRef}
                value={inputMessage}
                onChange={handleTextareaChange}
                onKeyDown={handleKeyDown}
                placeholder={t('chat.placeholder')}
                className="chat-textarea"
                rows={1}
                maxLength={1000}
                disabled={isLoading}
              />
              <button
                onClick={() => handleSend()}
                disabled={!inputMessage.trim() || isLoading}
                className="chat-send-btn"
                title={t('chat.send_btn_title')}
              >
                <Send size={18} />
              </button>
            </div>
            <div className="chat-input-footer">
              <span>
                {t('chat.input_hint_prefix')}{' '}
                <strong>{t('chat.input_hint_send')}</strong>{' '}
                {t('chat.input_hint_middle')}{' '}
                <strong>{t('chat.input_hint_shift')}</strong>{' '}
                {t('chat.input_hint_newline')}
              </span>
              <span className={`char-counter ${inputMessage.length > 900 ? 'warning' : ''}`}>
                {inputMessage.length}/1000
              </span>
            </div>
          </footer>
        </section>
      </div>
    </div>
  );
}
