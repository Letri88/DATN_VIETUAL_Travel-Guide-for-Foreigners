import apiClient from './client';

// ==========================================
// API RAT SOAT LOG CHATBOT (CHUC NANG #28)
// ==========================================

export const getChatbotReviews = async (params = {}) => {
  const response = await apiClient.get('/api/admin/chatbot-reviews/', { params });
  return response.data;
};

export const getChatbotReviewStats = async () => {
  const response = await apiClient.get('/api/admin/chatbot-reviews/stats/');
  return response.data;
};

export const getChatbotReviewContext = async (messageId) => {
  const response = await apiClient.get(`/api/admin/chatbot-reviews/${messageId}/context/`);
  return response.data;
};

export const resolveChatbotReview = async (messageId) => {
  const response = await apiClient.post(`/api/admin/chatbot-reviews/${messageId}/resolve/`);
  return response.data;
};

export const bulkResolveChatbotReviews = async (messageIds) => {
  const response = await apiClient.post('/api/admin/chatbot-reviews/bulk-resolve/', {
    message_ids: messageIds
  });
  return response.data;
};

export const createFaqFromReview = async (messageId, data) => {
  const response = await apiClient.post(`/api/admin/chatbot-reviews/${messageId}/create-faq/`, data);
  return response.data;
};
