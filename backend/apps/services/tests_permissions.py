from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient, APIRequestFactory
from apps.users.models import User, UserRole, ProviderProfile, ProviderServiceCategory, VerificationStatusEnum
from apps.services.models import Service, ServiceType, Category, Region
from apps.users.permissions import IsProvider, IsOwnerProvider, IsApprovedForCategory, IsAdmin
from rest_framework.views import APIView
from rest_framework.response import Response

# Dummy Views for Testing
class DummyCreateServiceView(APIView):
    permission_classes = [IsProvider | IsAdmin, IsApprovedForCategory]
    
    def post(self, request):
        return Response({"status": "success"})

class DummyUpdateServiceView(APIView):
    permission_classes = [IsProvider | IsAdmin, IsOwnerProvider, IsApprovedForCategory]
    
    def put(self, request, pk):
        service = Service.objects.get(pk=pk)
        self.check_object_permissions(request, service)
        return Response({"status": "success"})

class PermissionTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.factory = APIRequestFactory()
        
        self.category = Category.objects.create(name="Tour", service_type="bookable")
        self.region = Region.objects.create(name="Ha Noi", province="Ha Noi")

        # Admin
        self.admin = User.objects.create_user(username='admin', email='admin@test.com', password='123', role=UserRole.ADMIN)
        
        # Foreigner
        self.foreigner = User.objects.create_user(username='foreigner', email='for@test.com', password='123', role=UserRole.FOREIGNER)

        # Provider 1: Tour approved, House pending
        self.provider_user1 = User.objects.create_user(username='provider1', email='p1@test.com', password='123', role=UserRole.PROVIDER)
        self.profile1 = ProviderProfile.objects.create(user=self.provider_user1, business_name="Provider 1")
        ProviderServiceCategory.objects.create(provider=self.profile1, category=ServiceType.TOUR, status=VerificationStatusEnum.APPROVED)
        ProviderServiceCategory.objects.create(provider=self.profile1, category=ServiceType.HOUSE, status=VerificationStatusEnum.PENDING)
        
        # Provider 2: Tour approved
        self.provider_user2 = User.objects.create_user(username='provider2', email='p2@test.com', password='123', role=UserRole.PROVIDER)
        self.profile2 = ProviderProfile.objects.create(user=self.provider_user2, business_name="Provider 2")
        ProviderServiceCategory.objects.create(provider=self.profile2, category=ServiceType.TOUR, status=VerificationStatusEnum.APPROVED)

        # Services
        self.service1 = Service.objects.create(
            provider=self.profile1, category=self.category, region=self.region,
            service_type=ServiceType.TOUR, title="Tour 1", price=100
        )
        self.service2 = Service.objects.create(
            provider=self.profile2, category=self.category, region=self.region,
            service_type=ServiceType.TOUR, title="Tour 2", price=200
        )

    def test_provider_create_approved_category_success(self):
        """Provider có category tour approved tạo Service loại tour thành công"""
        request = self.factory.post('/dummy/', {'service_type': 'tour'})
        request.user = self.provider_user1
        view = DummyCreateServiceView.as_view()
        response = view(request)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_provider_create_pending_category_fails(self):
        """cùng Provider đó cố tạo Service loại house khi house đang pending phải bị chặn 403"""
        request = self.factory.post('/dummy/', {'service_type': 'house'})
        request.user = self.provider_user1
        view = DummyCreateServiceView.as_view()
        response = view(request)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue('chờ Admin phê duyệt' in str(response.data.get('detail', '')) or 'chưa được duyệt' in str(response.data.get('detail', '')) or 'cha `c duyt' in str(response.data.get('detail', '')))

    def test_provider_update_own_service_success(self):
        """Provider sửa dịch vụ của chính mình thành công"""
        request = self.factory.put(f'/dummy/{self.service1.pk}/')
        request.user = self.provider_user1
        view = DummyUpdateServiceView.as_view()
        response = view(request, pk=self.service1.pk)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_provider_update_other_provider_service_fails(self):
        """Provider cố sửa dịch vụ của Provider khác bị chặn 403 dù cả hai cùng có category approved giống nhau"""
        request = self.factory.put(f'/dummy/{self.service2.pk}/')
        request.user = self.provider_user1 # trying to update service2 which belongs to provider2
        view = DummyUpdateServiceView.as_view()
        response = view(request, pk=self.service2.pk)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_access_any_provider_service(self):
        """Admin truy cập dữ liệu của bất kỳ Provider nào thành công bất kể trạng thái category"""
        request = self.factory.put(f'/dummy/{self.service1.pk}/')
        request.user = self.admin
        view = DummyUpdateServiceView.as_view()
        response = view(request, pk=self.service1.pk)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        request2 = self.factory.post('/dummy/', {'service_type': 'house'})
        request2.user = self.admin
        view2 = DummyCreateServiceView.as_view()
        response2 = view2(request2)
        self.assertEqual(response2.status_code, status.HTTP_200_OK)

    def test_foreigner_access_provider_api_fails(self):
        """Foreigner gọi nhầm API dành cho Provider bị chặn ngay ở role-level"""
        request = self.factory.post('/dummy/', {'service_type': 'tour'})
        request.user = self.foreigner
        view = DummyCreateServiceView.as_view()
        response = view(request)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
