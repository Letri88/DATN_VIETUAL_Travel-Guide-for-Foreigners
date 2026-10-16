import client from './client';

export const sendChatMessage = async ({ message, conversation_id = null, language = null }) => {
  const payload = { message };
  if (conversation_id) {
    payload.conversation_id = conversation_id;
  }
  if (language) {
    payload.language = language;
  }

  const headers = {};
  if (language) {
    headers['Accept-Language'] = language;
  }

  const response = await client.post('/api/chat/', payload, { headers });
  return response.data;
};

export const fetchChatHistory = async () => {
  const response = await client.get('/api/chat/history/');
  return response.data;
};

export const fetchChatDetail = async (conversationId) => {
  const response = await client.get(`/api/chat/history/${conversationId}/`);
  return response.data;
};

export const deleteChatConversation = async (conversationId) => {
  const response = await client.delete(`/api/chat/history/${conversationId}/`);
  return response.data;
};
