import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DecksService } from '../decks/decks.service.js';
import { User } from '../users/user.schema.js';
import { CredentialsDto } from './auth.dto.js';
import { hashPassword, verifyPassword } from './password.js';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly jwt: JwtService,
    private readonly decks: DecksService,
  ) {}

  async register({ username, password }: CredentialsDto) {
    const name = username.toLowerCase();
    if (await this.users.exists({ username: name })) {
      throw new ConflictException('That username is taken');
    }
    const user = await this.users.create({
      username: name,
      passwordHash: await hashPassword(password),
    });
    if (process.env.SEED_STARTER_DECK !== 'false') {
      await this.decks.createStarterDeck(user._id.toString());
    }
    return this.session(user._id.toString(), user.username);
  }

  async login({ username, password }: CredentialsDto) {
    const user = await this.users.findOne({ username: username.toLowerCase() });
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      throw new UnauthorizedException('Wrong username or password');
    }
    return this.session(user._id.toString(), user.username);
  }

  private async session(id: string, username: string) {
    const token = await this.jwt.signAsync({ sub: id, username });
    return { token, user: { id, username } };
  }
}
