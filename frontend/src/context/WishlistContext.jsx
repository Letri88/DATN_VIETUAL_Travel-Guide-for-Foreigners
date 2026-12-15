import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { wishlistAPI } from '../api/wishlist';
import { useAuth } from './AuthContext';
import notify from '../utils/notify';

const WishlistContext = createContext({
  savedServiceIds: [],
  savedFoodSpotIds: [],
  totalCount: 0,
  isServiceSaved: () => false,
  isFoodSpotSaved: () => false,
  toggleWishlist: async () => ({ saved: false }),
  refreshWishlistIds: async () => {},
});

export function WishlistProvider({ children }) {
  const { isAuthenticated, user } = useAuth();
  const { t } = useTranslation();
  const [savedServiceIds, setSavedServiceIds] = useState([]);
  const [savedFoodSpotIds, setSavedFoodSpotIds] = useState([]);

  const refreshWishlistIds = useCallback(async () => {
    if (!isAuthenticated) {
      setSavedServiceIds([]);
      setSavedFoodSpotIds([]);
      return;
    }
    try {
      const res = await wishlistAPI.getWishlist('all');
      setSavedServiceIds(Array.isArray(res?.saved_service_ids) ? res.saved_service_ids : []);
      setSavedFoodSpotIds(Array.isArray(res?.saved_food_spot_ids) ? res.saved_food_spot_ids : []);
    } catch {
      // Ignore silent sync error
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshWishlistIds();
  }, [refreshWishlistIds, user?.id]);

  const isServiceSaved = useCallback(
    (serviceId) => savedServiceIds.includes(Number(serviceId)),
    [savedServiceIds]
  );

  const isFoodSpotSaved = useCallback(
    (spotId) => savedFoodSpotIds.includes(Number(spotId)),
    [savedFoodSpotIds]
  );

  const toggleWishlist = useCallback(
    async (itemType, itemId) => {
      if (!isAuthenticated) {
        notify.info(
          t('wishlist.login_required_title', 'Vui lòng đăng nhập'),
          t('wishlist.login_required_desc', 'Bạn cần đăng nhập tài khoản để lưu mục yêu thích.')
        );
        return { saved: false, requiresAuth: true };
      }

      const numId = Number(itemId);
      const isService = itemType === 'service';
      const prevList = isService ? savedServiceIds : savedFoodSpotIds;
      const wasSaved = prevList.includes(numId);

      // Optimistic update
      if (isService) {
        setSavedServiceIds((prev) => (wasSaved ? prev.filter((id) => id !== numId) : [numId, ...prev]));
      } else {
        setSavedFoodSpotIds((prev) => (wasSaved ? prev.filter((id) => id !== numId) : [numId, ...prev]));
      }

      try {
        const res = await wishlistAPI.toggleWishlist(itemType, numId);
        const nowSaved = Boolean(res?.saved);
        if (nowSaved) {
          notify.success(t('wishlist.saved_toast', 'Đã lưu vào Danh sách Yêu thích!'));
        } else {
          notify.info(t('wishlist.removed_toast', 'Đã bỏ khỏi Danh sách Yêu thích.'));
        }
        return { saved: nowSaved };
      } catch (err) {
        // Revert on error
        if (isService) {
          setSavedServiceIds(prevList);
        } else {
          setSavedFoodSpotIds(prevList);
        }
        notify.error(err?.response?.data?.message || t('wishlist.toggle_error', 'Không thể cập nhật danh sách yêu thích.'));
        return { saved: wasSaved };
      }
    },
    [isAuthenticated, savedServiceIds, savedFoodSpotIds, t]
  );

  const totalCount = savedServiceIds.length + savedFoodSpotIds.length;

  return (
    <WishlistContext.Provider
      value={{
        savedServiceIds,
        savedFoodSpotIds,
        totalCount,
        isServiceSaved,
        isFoodSpotSaved,
        toggleWishlist,
        refreshWishlistIds,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  return useContext(WishlistContext);
}
