import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { User } from '../database/entities';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AccountService } from './account.service';
import { GoogleService } from './google.service';
import { MailService } from './mail.service';
import { JwtAuthGuard } from './jwt-auth.guard';

@Global()
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([User]),
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_SECRET;
        if (!secret) throw new Error('JWT_SECRET is not set (see .env.example)');
        const minutes = Number(process.env.JWT_EXPIRE_MINUTES ?? 1440);
        return {
          secret,
          signOptions: { algorithm: 'HS256', expiresIn: minutes * 60 },
          verifyOptions: { algorithms: ['HS256'] },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AccountService, MailService, GoogleService, JwtAuthGuard],
  // the guard is used by other modules, which need the User repository with it
  exports: [JwtModule, JwtAuthGuard, TypeOrmModule],
})
export class AuthModule {}
