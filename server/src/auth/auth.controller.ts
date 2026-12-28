import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RateLimit, RateLimitGuard } from '../common/rate-limit';
import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser } from './auth-user';
import { AuthService } from './auth.service';
import { ForgotPasswordDto, GoogleDto, ResetPasswordDto, SetEmailDto, TokenDto } from './account.dto';
import { AccountService } from './account.service';
import { ChangePasswordDto, ChangeUsernameDto, CredentialsDto, DeleteAccountDto, SignupDto } from './credentials.dto';
import { JwtAuthGuard } from './jwt-auth.guard';

@ApiTags('Auth')
@ApiBearerAuth()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly account: AccountService,
  ) {}

  @Post('signup')
  @UseGuards(RateLimitGuard)
  @RateLimit('signup', 60, 3600)
  signup(@Body() body: SignupDto) {
    return this.auth.signup(body);
  }

  @Post('login')
  @UseGuards(RateLimitGuard)
  @RateLimit('login', 10, 60)
  @HttpCode(200)
  login(@Body() body: CredentialsDto) {
    return this.auth.login(body);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() { id }: AuthUser) {
    return this.account.me(id);
  }

  /** What the sign-in pages may offer. */
  @Get('options')
  options() {
    return this.account.options();
  }

  @Put('email')
  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit('email', 5, 3600)
  setEmail(@CurrentUser() { id }: AuthUser, @Body() body: SetEmailDto) {
    return this.account.setEmail(id, body.email, body.password);
  }

  @Post('email/verify')
  @HttpCode(200)
  verifyEmail(@Body() body: TokenDto) {
    return this.account.verifyEmail(body.token);
  }

  @Post('password/forgot')
  @UseGuards(RateLimitGuard)
  @RateLimit('forgot', 5, 3600)
  @HttpCode(200)
  forgotPassword(@Body() body: ForgotPasswordDto) {
    return this.account.forgotPassword(body.email);
  }

  @Post('password/reset')
  @UseGuards(RateLimitGuard)
  @RateLimit('reset', 20, 3600)
  @HttpCode(200)
  resetPassword(@Body() body: ResetPasswordDto) {
    return this.account.resetPassword(body.token, body.password);
  }

  @Post('google')
  @UseGuards(RateLimitGuard)
  @RateLimit('google', 20, 60)
  @HttpCode(200)
  google(@Body() body: GoogleDto) {
    return this.account.googleSignIn(body.credential);
  }

  @Get('activity')
  @UseGuards(JwtAuthGuard)
  activity(@CurrentUser() actor: AuthUser) {
    return this.auth.getActivity(actor.id);
  }

  @Patch('username')
  @UseGuards(JwtAuthGuard)
  changeUsername(@CurrentUser() actor: AuthUser, @Body() body: ChangeUsernameDto) {
    return this.auth.changeUsername(actor, body.username);
  }

  @Patch('password')
  @UseGuards(JwtAuthGuard)
  changePassword(@CurrentUser() actor: AuthUser, @Body() body: ChangePasswordDto) {
    return this.auth.changePassword(actor, body);
  }

  @Delete('account')
  @UseGuards(JwtAuthGuard)
  deleteAccount(@CurrentUser() actor: AuthUser, @Body() body: DeleteAccountDto) {
    return this.auth.deleteAccount(actor, body);
  }
}
