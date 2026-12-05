import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { ChangePasswordDto, ForgotDto, LoginDto, RefreshDto, RegisterDto, ResetPasswordDto, TokenDto, UpdateProfileDto } from '../common/dto';
import { JwtGuard } from '../common/guards';
import { PrismaService } from '../prisma/prisma.service';

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService, private prisma: PrismaService) {}

  @Post('register')
  register(@Body() dto: RegisterDto, @Req() req: any) {
    return this.auth.register(dto.name, dto.email, dto.password, req.headers['user-agent'], req.ip);
  }

  @Post('login')
  login(@Body() dto: LoginDto, @Req() req: any) {
    return this.auth.login(dto.email, dto.password, req.headers['user-agent'], req.ip);
  }

  @Post('refresh')
  refresh(@Body() dto: RefreshDto, @Req() req: any) {
    return this.auth.refresh(dto.refreshToken, req.headers['user-agent'], req.ip);
  }

  @Post('logout')
  logout(@Body() dto: RefreshDto) {
    return this.auth.logout(dto.refreshToken);
  }

  @Post('verify-email')
  verifyEmail(@Body() dto: TokenDto) {
    return this.auth.verifyEmail(dto.token);
  }

  @Post('resend-verification')
  @UseGuards(JwtGuard)
  async resendVerification(@Req() req: any) {
    await this.auth.issueToken(req.user.id, 'EMAIL_VERIFY');
    return { ok: true };
  }

  @Post('forgot-password')
  forgot(@Body() dto: ForgotDto) {
    return this.auth.forgotPassword(dto.email);
  }

  @Post('reset-password')
  reset(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto.token, dto.password);
  }

  @Get('me')
  @UseGuards(JwtGuard)
  async me(@Req() req: any) {
    const user = await this.prisma.user.findUnique({ where: { id: req.user.id } });
    const roles = await this.auth.rolesOf(req.user.id);
    return this.auth.toPublic(user, roles);
  }

  @Post('change-password')
  @UseGuards(JwtGuard)
  changePassword(@Body() dto: ChangePasswordDto, @Req() req: any) {
    return this.auth.changePassword(req.user.id, dto.currentPassword, dto.newPassword);
  }

  @Post('profile')
  @UseGuards(JwtGuard)
  async updateProfile(@Body() dto: UpdateProfileDto, @Req() req: any) {
    const user = await this.prisma.user.update({ where: { id: req.user.id }, data: { name: dto.name } });
    const roles = await this.auth.rolesOf(req.user.id);
    return this.auth.toPublic(user, roles);
  }
}
