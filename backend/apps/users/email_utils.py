import os
from django.core.mail import EmailMultiAlternatives
from django.conf import settings

FRONTEND_URL = os.getenv('FRONTEND_URL', 'http://localhost:5173')


def send_verification_email(user, token_str):
    """
    Gửi email HTML chuyên nghiệp chứa Nút Xác Nhận Tài Khoản.
    """
    verification_url = f"{FRONTEND_URL}/verify-email?token={token_str}"

    subject = "🇻🇳 Vietual - Xác nhận đăng ký tài khoản của bạn (Come Viet. Get Viet.)"
    from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', 'Vietual <noreply@vietual.vn>')
    to = [user.email]

    text_content = f"""Xin chào {user.username},

Cảm ơn bạn đã đăng ký tài khoản tại Vietual - Nền tảng cẩm nang số đa ngôn ngữ tại Việt Nam!
Vui lòng nhấp vào liên kết sau để kích hoạt tài khoản của bạn:
{verification_url}

Liên kết này có hiệu lực trong vòng 24 giờ.

Trân trọng,
Đội ngũ Vietual
"""

    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body {{ font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; }}
        .container {{ max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }}
        .header {{ background: linear-gradient(135deg, #0d9488 0%, #065f46 100%); padding: 32px 24px; text-align: center; color: #ffffff; }}
        .header h1 {{ margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px; }}
        .header p {{ margin: 6px 0 0; opacity: 0.9; font-size: 14px; font-weight: 600; letter-spacing: 0.5px; }}
        .content {{ padding: 36px 28px; color: #1e293b; line-height: 1.6; font-size: 15px; }}
        .btn-wrapper {{ text-align: center; margin: 32px 0; }}
        .btn {{ display: inline-block; background: linear-gradient(135deg, #0d9488 0%, #0f766e 100%); color: #ffffff !important; text-decoration: none; padding: 14px 36px; border-radius: 50px; font-weight: 700; font-size: 16px; box-shadow: 0 4px 14px rgba(13, 148, 136, 0.4); }}
        .footer {{ background: #f1f5f9; padding: 20px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; }}
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Vietual</h1>
          <p>COME VIET. GET VIET.</p>
        </div>
        <div class="content">
          <h2 style="color: #0f172a; margin-top: 0;">Chào mừng bạn đến với Vietual! 🎉</h2>
          <p>Cảm ơn bạn đã đăng ký tài khoản. Để bắt đầu khám phá các cẩm nang, dịch vụ du lịch và tiện ích sinh sống tại Việt Nam, vui lòng nhấn vào nút bên dưới để xác nhận email:</p>
          <div class="btn-wrapper">
            <a href="{verification_url}" class="btn" target="_blank">XÁC NHẬN TÀI KHOẢN NGAY</a>
          </div>
          <p style="font-size: 13px; color: #64748b;">Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email. Liên kết xác nhận có hiệu lực trong vòng 24 giờ.</p>
        </div>
        <div class="footer">
          © 2026 Vietual. Nền tảng cẩm nang số đa ngôn ngữ cho người nước ngoài tại Việt Nam.
        </div>
      </div>
    </body>
    </html>
    """

    msg = EmailMultiAlternatives(subject, text_content, from_email, to)
    msg.attach_alternative(html_content, "text/html")
    msg.send(fail_silently=True)
