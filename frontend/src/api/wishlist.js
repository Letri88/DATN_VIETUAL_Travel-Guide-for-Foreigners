import apiClient from './client';

export const wishlistAPI = {
  async getWishlist(type = 'all') {
    const response = await apiClient.get('/api/wishlist/', {
      params: type && type !== 'all' ? { type } : {},
    });
    return response.data;
  },

  async toggleWishlist(itemType, itemId) {
    const response = await apiClient.post('/api/wishlist/toggle/', {
      item_type: itemType,
      item_id: itemId,
    });
    return response.data;
  },

  async removeWishlistItem(wishlistId) {
    const response = await apiClient.delete(`/api/wishlist/${wishlistId}/`);
    return response.data;
  },
};
