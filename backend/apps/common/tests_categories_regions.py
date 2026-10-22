from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from apps.users.models import UserRole, ProviderProfile
from apps.common.models import Category, Region, ServiceTypeEnum
from apps.services.models import Service, ServiceType, ServiceStatus
from apps.interactions.models import ContactRequest, Complaint, ComplaintTargetType, ComplaintStatus
from apps.users.models import ProviderServiceCategory, VerificationStatusEnum

User = get_user_model()


class CategoryRegionCRUDTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()

        # 1. Admin User
        self.admin_user = User.objects.create_user(
            username='admin_common',
            email='admin@vietual.com',
            password='AdminPassword123!',
            role=UserRole.ADMIN
        )

        # 2. Regular User (Foreigner)
        self.regular_user = User.objects.create_user(
            username='tourist_john',
            email='john@example.com',
            password='UserPassword123!',
            role=UserRole.FOREIGNER
        )

        # 3. Provider User & Profile
        self.provider_user = User.objects.create_user(
            username='provider_danang',
            email='provider@vietual.com',
            password='ProviderPassword123!',
            role=UserRole.PROVIDER
        )
        self.provider_profile = ProviderProfile.objects.create(
            user=self.provider_user,
            business_name="Danang Discovery Ltd.",
            verification_document="https://example.com/license.pdf"
        )

        # 4. Initial Master Data
        self.cat_tour = Category.objects.create(name="Tour du lich", service_type=ServiceTypeEnum.BOOKABLE)
        self.cat_vehicle = Category.objects.create(name="Thue xe tu lai", service_type=ServiceTypeEnum.LISTING)
        self.region_danang = Region.objects.create(name="Hai Chau", province="Da Nang")
        self.region_hanoi = Region.objects.create(name="Hoan Kiem", province="Ha Noi")

    def test_01_public_can_list_categories(self):
        """Khach vang lai co the xem danh sach Category, ho tro ca phan trang va ?all=true"""
        # Danh sach co phan trang mac dinh
        response = self.client.get('/api/common/categories/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('results', response.data)
        self.assertEqual(len(response.data['results']), 2)

        # Danh sach khong phan trang khi truyen all=true
        response_all = self.client.get('/api/common/categories/?all=true')
        self.assertEqual(response_all.status_code, status.HTTP_200_OK)
        self.assertIsInstance(response_all.data, list)
        self.assertEqual(len(response_all.data), 2)

        # Loc theo service_type
        response_filter = self.client.get('/api/common/categories/?service_type=bookable')
        self.assertEqual(response_filter.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response_filter.data['results']), 1)
        self.assertEqual(response_filter.data['results'][0]['name'], "Tour du lich")

    def test_02_public_can_list_regions(self):
        """Khach vang lai co the xem danh sach Region va tim kiem"""
        response = self.client.get('/api/common/regions/?all=true')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 2)

        # Tim kiem theo tinh thanh
        res_search = self.client.get('/api/common/regions/?province=Da Nang')
        self.assertEqual(res_search.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_search.data['results']), 1)
        self.assertEqual(res_search.data['results'][0]['name'], "Hai Chau")

    def test_03_non_admin_cannot_create_or_modify_category(self):
        """Nguoi dung thuong hoac Provider bi chan khi co tinh tao/sua/xoa"""
        # Khach chua dang nhap
        res_unauth = self.client.post('/api/common/categories/', {
            'name': 'Hack Category',
            'service_type': 'bookable'
        })
        self.assertEqual(res_unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        # User thuong da dang nhap
        self.client.force_authenticate(user=self.regular_user)
        res_forbidden = self.client.post('/api/common/categories/', {
            'name': 'Hack Category',
            'service_type': 'bookable'
        })
        self.assertEqual(res_forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # Provider da dang nhap cung khong duoc phep
        self.client.force_authenticate(user=self.provider_user)
        res_provider = self.client.delete(f'/api/common/categories/{self.cat_tour.id}/')
        self.assertEqual(res_provider.status_code, status.HTTP_403_FORBIDDEN)

    def test_04_admin_can_create_category_success(self):
        """Admin tao moi Category thanh cong"""
        self.client.force_authenticate(user=self.admin_user)
        payload = {
            'name': 'Dich vu Sim 4G',
            'service_type': 'listing'
        }
        response = self.client.post('/api/common/categories/', payload)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['name'], 'Dich vu Sim 4G')
        self.assertEqual(response.data['service_type'], 'listing')
        self.assertTrue(Category.objects.filter(name='Dich vu Sim 4G').exists())

    def test_05_duplicate_category_validation(self):
        """Kiem tra loi khi tao trung ten Category trong cung service_type"""
        self.client.force_authenticate(user=self.admin_user)
        payload = {
            'name': 'Tour du lich',
            'service_type': 'bookable'
        }
        response = self.client.post('/api/common/categories/', payload)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('name', response.data)

    def test_06_admin_can_update_category(self):
        """Admin co the cap nhat Category"""
        self.client.force_authenticate(user=self.admin_user)
        response = self.client.patch(f'/api/common/categories/{self.cat_vehicle.id}/', {
            'name': 'Cho thue xe may & oto'
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.cat_vehicle.refresh_from_db()
        self.assertEqual(self.cat_vehicle.name, 'Cho thue xe may & oto')

    def test_07_admin_can_create_and_update_region(self):
        """Admin tao va cap nhat Region thanh cong, tu choi trung lap"""
        self.client.force_authenticate(user=self.admin_user)
        
        # 1. Tao moi
        res_create = self.client.post('/api/common/regions/', {
            'name': 'Ngu Hanh Son',
            'province': 'Da Nang'
        })
        self.assertEqual(res_create.status_code, status.HTTP_201_CREATED)
        region_id = res_create.data['id']

        # 2. Tao trung lap
        res_dup = self.client.post('/api/common/regions/', {
            'name': 'Ngu Hanh Son',
            'province': 'Da Nang'
        })
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Cap nhat
        res_patch = self.client.patch(f'/api/common/regions/{region_id}/', {
            'name': 'Quan Ngu Hanh Son'
        })
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)
        self.assertEqual(res_patch.data['name'], 'Quan Ngu Hanh Son')

    def test_08_cannot_delete_category_in_use(self):
        """Chan xoa Category neu dang co Service truc thuoc lien ket"""
        # Tao 1 service gan voi cat_tour
        Service.objects.create(
            provider=self.provider_profile,
            category=self.cat_tour,
            region=self.region_danang,
            service_type=ServiceType.TOUR,
            title="Tour Ba Na Hills 1 Ngay",
            status=ServiceStatus.PUBLISHED,
            description='Chi tiet tour', price=1000000
        )

        self.client.force_authenticate(user=self.admin_user)
        response = self.client.delete(f'/api/common/categories/{self.cat_tour.id}/')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data['code'], 'CATEGORY_IN_USE')
        self.assertTrue(Category.objects.filter(id=self.cat_tour.id).exists())

    def test_09_cannot_delete_region_in_use(self):
        """Chan xoa Region neu dang co Service truc thuoc lien ket"""
        Service.objects.create(
            provider=self.provider_profile,
            category=self.cat_vehicle,
            region=self.region_hanoi,
            service_type=ServiceType.VEHICLE,
            title="Thue xe Wave Alpha Ha Noi",
            status=ServiceStatus.PUBLISHED,
            description='Xe may con moi', price=150000
        )

        self.client.force_authenticate(user=self.admin_user)
        response = self.client.delete(f'/api/common/regions/{self.region_hanoi.id}/')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data['code'], 'REGION_IN_USE')
        self.assertTrue(Region.objects.filter(id=self.region_hanoi.id).exists())

    def test_10_admin_can_delete_unused_category_and_region(self):
        """Xoa thanh cong khi Category va Region chua co Service nao su dung"""
        self.client.force_authenticate(user=self.admin_user)
        
        # Xoa cat_vehicle (chua co service)
        res_del_cat = self.client.delete(f'/api/common/categories/{self.cat_vehicle.id}/')
        self.assertEqual(res_del_cat.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Category.objects.filter(id=self.cat_vehicle.id).exists())

        # Xoa region_danang (chua co service)
        res_del_reg = self.client.delete(f'/api/common/regions/{self.region_danang.id}/')
        self.assertEqual(res_del_reg.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Region.objects.filter(id=self.region_danang.id).exists())



    def test_11_get_category_associated_services(self):
        """Tra ve danh sach chi tiet cac Service dang truc thuoc Category"""
        # Tao 2 service gan voi cat_tour
        Service.objects.create(
            provider=self.provider_profile,
            category=self.cat_tour,
            region=self.region_danang,
            service_type=ServiceType.TOUR,
            title="Tour Ba Na Hills Sang Trong",
            description="Mo ta tour",
            status=ServiceStatus.PUBLISHED,
            price=1200000
        )
        Service.objects.create(
            provider=self.provider_profile,
            category=self.cat_tour,
            region=self.region_hanoi,
            service_type=ServiceType.TOUR,
            title="Tour Chua Huong 1 Ngay",
            description="Mo ta tour chua huong",
            status=ServiceStatus.PENDING_REVIEW,
            price=800000
        )

        response = self.client.get(f'/api/common/categories/{self.cat_tour.id}/services/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['total_services'], 2)
        self.assertEqual(len(response.data['services']), 2)
        first_svc = response.data['services'][0]
        self.assertIn('title', first_svc)
        self.assertIn('provider_name', first_svc)
        self.assertEqual(first_svc['provider_name'], "Danang Discovery Ltd.")

    def test_12_get_region_associated_services(self):
        """Tra ve danh sach chi tiet cac Service dang truc thuoc Region"""
        Service.objects.create(
            provider=self.provider_profile,
            category=self.cat_vehicle,
            region=self.region_danang,
            service_type=ServiceType.VEHICLE,
            title="Thue xe Vision Da Nang",
            description="Xe may con moi",
            status=ServiceStatus.PUBLISHED,
            price=120000
        )

        response = self.client.get(f'/api/common/regions/{self.region_danang.id}/services/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['total_services'], 1)
        self.assertEqual(response.data['services'][0]['title'], "Thue xe Vision Da Nang")
        self.assertEqual(response.data['services'][0]['provider_name'], "Danang Discovery Ltd.")

    def test_13_deactivate_category_cascade_hides_services(self):
        """Ngung hoat dong danh muc tu dong chuyen cac dich vu sang status=hidden"""
        svc = Service.objects.create(
            provider=self.provider_profile,
            category=self.cat_tour,
            region=self.region_danang,
            service_type=ServiceType.TOUR,
            title="Tour Da Nang 1 Ngay",
            description="Mo ta tour",
            status=ServiceStatus.PUBLISHED,
            price=900000
        )

        self.client.force_authenticate(user=self.admin_user)
        response = self.client.post(f'/api/common/categories/{self.cat_tour.id}/deactivate/', {'action': 'deactivate'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.cat_tour.refresh_from_db()
        self.assertFalse(self.cat_tour.is_active)

        svc.refresh_from_db()
        self.assertEqual(svc.status, ServiceStatus.HIDDEN)

    def test_14_force_delete_category_without_bookings_success(self):
        """Xoa triet de danh muc va cac bai dang ranh (chua co booking) thanh cong"""
        svc = Service.objects.create(
            provider=self.provider_profile,
            category=self.cat_vehicle,
            region=self.region_hanoi,
            service_type=ServiceType.VEHICLE,
            title="Thue xe may Test",
            description="Mo ta",
            status=ServiceStatus.PENDING_REVIEW,
            price=100000
        )

        self.client.force_authenticate(user=self.admin_user)
        response = self.client.delete(f'/api/common/categories/{self.cat_vehicle.id}/force_delete/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(Category.objects.filter(id=self.cat_vehicle.id).exists())
        self.assertFalse(Service.objects.filter(id=svc.id).exists())

    def test_15_deactivate_region_cascade_hides_services(self):
        """Ngung hoat dong khu vuc tu dong chuyen cac bai dang sang status=hidden"""
        svc = Service.objects.create(
            provider=self.provider_profile,
            category=self.cat_tour,
            region=self.region_hanoi,
            service_type=ServiceType.TOUR,
            title="Tour Ha Noi City",
            description="Mo ta",
            status=ServiceStatus.PUBLISHED,
            price=500000
        )

        self.client.force_authenticate(user=self.admin_user)
        response = self.client.post(f'/api/common/regions/{self.region_hanoi.id}/deactivate/', {'action': 'deactivate'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.region_hanoi.refresh_from_db()
        self.assertFalse(self.region_hanoi.is_active)

        svc.refresh_from_db()
        self.assertEqual(svc.status, ServiceStatus.HIDDEN)


    def test_16_stats_endpoint(self):
        """API /stats tra ve dung tong so, active va inactive cua category va region"""
        self.client.force_authenticate(user=self.admin_user)
        # Tao them category inactive
        Category.objects.create(name="Danh muc cu", service_type=ServiceTypeEnum.LISTING, is_active=False)
        
        res_cat = self.client.get('/api/common/categories/stats/')
        self.assertEqual(res_cat.status_code, status.HTTP_200_OK)
        self.assertEqual(res_cat.data['total'], 3)
        self.assertEqual(res_cat.data['active'], 2)
        self.assertEqual(res_cat.data['inactive'], 1)

        res_reg = self.client.get('/api/common/regions/stats/')
        self.assertEqual(res_reg.status_code, status.HTTP_200_OK)
        self.assertEqual(res_reg.data['total'], 2)
        self.assertEqual(res_reg.data['active'], 2)
        self.assertEqual(res_reg.data['inactive'], 0)

    def test_17_meta_views_exclude_inactive_master_data(self):
        """Provider va Public Meta View khong duoc tra ve Category va Region da bi is_active=False"""
        # Deactivate 1 category va 1 region
        self.cat_vehicle.is_active = False
        self.cat_vehicle.save()
        self.region_hanoi.is_active = False
        self.region_hanoi.save()

        # Public meta
        res_pub = self.client.get('/api/public/services/meta/')
        self.assertEqual(res_pub.status_code, status.HTTP_200_OK)
        cat_ids = [c['id'] for c in res_pub.data['categories']]
        reg_ids = [r['id'] for r in res_pub.data['regions']]
        self.assertNotIn(self.cat_vehicle.id, cat_ids)
        self.assertNotIn(self.region_hanoi.id, reg_ids)
        self.assertIn(self.cat_tour.id, cat_ids)
        self.assertIn(self.region_danang.id, reg_ids)

        # Provider meta
        self.client.force_authenticate(user=self.provider_user)
        res_prov = self.client.get('/api/provider/services/meta/')
        self.assertEqual(res_prov.status_code, status.HTTP_200_OK)
        prov_cat_ids = [c['id'] for c in res_prov.data['categories']]
        prov_reg_ids = [r['id'] for r in res_prov.data['regions']]
        self.assertNotIn(self.cat_vehicle.id, prov_cat_ids)
        self.assertNotIn(self.region_hanoi.id, prov_reg_ids)

    def test_18_service_serializer_rejects_inactive_category_or_region(self):
        """Tao moi dich vu voi category hoac region is_active=False phai bi tu choi 400"""
        # Approve provider category for TOUR
        ProviderServiceCategory.objects.create(
            provider=self.provider_profile,
            category=ServiceType.TOUR,
            status=VerificationStatusEnum.APPROVED
        )

        self.cat_tour.is_active = False
        self.cat_tour.save()

        self.client.force_authenticate(user=self.provider_user)
        payload = {
            "title": "Tour Ba Na Hills",
            "service_type": "tour",
            "category": self.cat_tour.id,
            "region": self.region_danang.id,
            "price": 1000000
        }
        res = self.client.post('/api/provider/services/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('category', res.data)

        # Gio bat lai category, nhung tat region
        self.cat_tour.is_active = True
        self.cat_tour.save()
        self.region_danang.is_active = False
        self.region_danang.save()

        res2 = self.client.post('/api/provider/services/', payload, format='json')
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('region', res2.data)

    def test_19_service_serializer_rejects_mismatched_service_type(self):
        """Tao Tour du lich nhung chon danh muc Listing phai bi chan do lech loai hinh"""
        ProviderServiceCategory.objects.create(
            provider=self.provider_profile,
            category=ServiceType.TOUR,
            status=VerificationStatusEnum.APPROVED
        )

        self.client.force_authenticate(user=self.provider_user)
        payload = {
            "title": "Tour Sai Gon - Mien Tay",
            "service_type": "tour",
            "category": self.cat_vehicle.id, # cat_vehicle la LISTING, khong phai TOUR/BOOKABLE!
            "region": self.region_danang.id,
            "price": 800000
        }
        res = self.client.post('/api/provider/services/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('category', res.data)

    def test_20_force_delete_blocked_by_contact_request(self):
        """Khong the force_delete danh muc hoac khu vuc neu da co ContactRequest tu khach"""
        svc = Service.objects.create(
            provider=self.provider_profile,
            category=self.cat_vehicle,
            region=self.region_danang,
            service_type=ServiceType.VEHICLE,
            title="Thue xe may Honda Wave",
            status=ServiceStatus.PUBLISHED,
            price=150000
        )
        ContactRequest.objects.create(
            user=self.regular_user,
            service=svc,
            message="Toi muon thue xe trong 3 ngay toi Da Nang."
        )

        self.client.force_authenticate(user=self.admin_user)
        res_cat = self.client.delete(f'/api/common/categories/{self.cat_vehicle.id}/force_delete/')
        self.assertEqual(res_cat.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(res_cat.data['code'], 'HAS_CONTACT_REQUESTS')

        res_reg = self.client.delete(f'/api/common/regions/{self.region_danang.id}/force_delete/')
        self.assertEqual(res_reg.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(res_reg.data['code'], 'HAS_CONTACT_REQUESTS')

    def test_21_force_delete_blocked_by_active_complaint(self):
        """Khong the force_delete neu dang co Khieu nai (Complaint) chua giai quyet tren dich vu"""
        svc = Service.objects.create(
            provider=self.provider_profile,
            category=self.cat_vehicle,
            region=self.region_danang,
            service_type=ServiceType.VEHICLE,
            title="Thue xe Exciter",
            status=ServiceStatus.PUBLISHED,
            price=200000
        )
        Complaint.objects.create(
            reporter=self.regular_user,
            target_type=ComplaintTargetType.SERVICE,
            target_id=svc.id,
            content="Chu xe khong giao xe dung hen.",
            status=ComplaintStatus.OPEN
        )

        self.client.force_authenticate(user=self.admin_user)
        res_cat = self.client.delete(f'/api/common/categories/{self.cat_vehicle.id}/force_delete/')
        self.assertEqual(res_cat.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(res_cat.data['code'], 'HAS_ACTIVE_COMPLAINTS')

    def test_22_public_service_list_excludes_services_of_inactive_master_data(self):
        """Trang tim kiem va chi tiet dich vu cong khai chan hien thi neu Category/Region bi inactive"""
        svc = Service.objects.create(
            provider=self.provider_profile,
            category=self.cat_tour,
            region=self.region_danang,
            service_type=ServiceType.TOUR,
            title="Tour Son Tra",
            status=ServiceStatus.PUBLISHED,
            price=600000
        )

        # Luc dang active: hien thi cong khai
        res1 = self.client.get('/api/public/services/')
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertEqual(res1.data['count'], 1)

        # Tat active cua region
        self.region_danang.is_active = False
        self.region_danang.save()

        # Dù service van la published (gia dinh truong hop chua bi cascade cap nhat) thi Public API van chan phong thu
        res2 = self.client.get('/api/public/services/')
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertEqual(res2.data['count'], 0)

        # API chi tiet cung tra ve 404
        res_detail = self.client.get(f'/api/public/services/{svc.id}/')
        self.assertEqual(res_detail.status_code, status.HTTP_404_NOT_FOUND)
