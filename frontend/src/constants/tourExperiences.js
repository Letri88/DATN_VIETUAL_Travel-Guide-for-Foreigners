/**
 * Cấu hình dùng chung cho phần Khám phá Trải nghiệm Tour
 * Khớp trực tiếp với các giá trị lọc `tour_category` trong ServicesPage.jsx
 */
export const TOUR_EXPERIENCES = [
  {
    key: 'eco_garden',
    badgeKey: 'tour_exp.eco_badge',
    titleKey: 'tour_exp.eco_title',
    shortKey: 'tour_exp.eco_short',
    descKey: 'tour_exp.eco_desc',
    accent: '#ffffff',
    image:
      'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=900&q=85',
    to: '/services?type=tour&tour_category=eco_garden',
  },
  {
    key: 'adventure',
    badgeKey: 'tour_exp.adv_badge',
    titleKey: 'tour_exp.adv_title',
    shortKey: 'tour_exp.adv_short',
    descKey: 'tour_exp.adv_desc',
    accent: '#fb923c',
    image:
      'https://images.unsplash.com/photo-1507608616759-54f48f0af0ee?auto=format&fit=crop&w=900&q=85',
    to: '/services?type=tour&tour_category=adventure',
  },
  {
    key: 'food_street',
    badgeKey: 'tour_exp.food_badge',
    titleKey: 'tour_exp.food_title',
    shortKey: 'tour_exp.food_short',
    descKey: 'tour_exp.food_desc',
    accent: '#ffffff',
    image:
      'https://images.unsplash.com/photo-1555126634-323283e090fa?auto=format&fit=crop&w=900&q=85',
    to: '/services?type=tour&tour_category=food_street',
  },
  {
    key: 'cultural',
    badgeKey: 'tour_exp.cult_badge',
    titleKey: 'tour_exp.cult_title',
    shortKey: 'tour_exp.cult_short',
    descKey: 'tour_exp.cult_desc',
    accent: '#fb923c',
    image:
      'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=900&q=85',
    to: '/services?type=tour&tour_category=cultural',
  },
  {
    key: 'beach_resort',
    badgeKey: 'tour_exp.beach_badge',
    titleKey: 'tour_exp.beach_title',
    shortKey: 'tour_exp.beach_short',
    descKey: 'tour_exp.beach_desc',
    accent: '#ffffff',
    image:
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=85',
    to: '/services?type=tour&tour_category=beach_resort',
  },
  {
    key: 'city_experience',
    badgeKey: 'tour_exp.city_badge',
    titleKey: 'tour_exp.city_title',
    shortKey: 'tour_exp.city_short',
    descKey: 'tour_exp.city_desc',
    accent: '#fb923c',
    image:
      'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=900&q=85',
    to: '/services?type=tour&tour_category=city_experience',
  },
];

export const QUICK_SERVICE_LINKS = [
  { iconKey: 'layers', labelKey: 'nav.services_all', descKey: 'nav.services_all_desc', to: '/services' },
  { iconKey: 'home', labelKey: 'nav.services_house', descKey: 'nav.services_house_desc', to: '/services?type=house' },
  { iconKey: 'car', labelKey: 'nav.services_vehicle', descKey: 'nav.services_vehicle_desc', to: '/services?type=vehicle' },
  { iconKey: 'smartphone', labelKey: 'nav.services_sim', descKey: 'nav.services_sim_desc', to: '/services?type=sim' },
  { iconKey: 'briefcase', labelKey: 'nav.services_job', descKey: 'nav.services_job_desc', to: '/services?type=job' },
];
