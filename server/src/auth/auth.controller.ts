import { Body, Controller, Delete, Get, HttpCode, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser } from './auth-user';
import { AuthService } from './auth.service';
import { ChangePasswordDto, ChangeUsernameDto, CredentialsDto, DeleteAccountDto, SignupDto } from './credentials.dto';
import { JwtAuthGuard } from './jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('signup')
  signup(@Body() body: SignupDto) {
    return this.auth.signup(body);
  }

  @Post('login')
  @HttpCode(200)
  login(@Body() body: CredentialsDto) {
    return this.auth.login(body);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() { id, username, role, createdAt }: AuthUser) {
    return { id, username, role, created_at: createdAt };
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
