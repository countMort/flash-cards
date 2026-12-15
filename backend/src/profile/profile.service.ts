import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AI_PROVIDER_IDS, AI_PROVIDERS } from '../ai/providers.js';
import type { AiProvider } from '../ai/providers.js';
import { mask, open, seal } from '../users/secret-box.js';
import { User } from '../users/user.schema.js';
import { UpdateProfileDto } from './profile.dto.js';

export interface ProfileView {
  username: string;
  createdAt?: Date;
  aiProvider: AiProvider;
  aiModel: string;
  /** Masked keys ("sk-…a1b2") or null when none is saved. Full keys never leave the server. */
  aiKeys: Record<AiProvider, string | null>;
  /** True when the chosen provider has a key, so pictures can be drawn. */
  imageGeneration: boolean;
  providers: typeof AI_PROVIDERS;
}

@Injectable()
export class ProfileService {
  constructor(@InjectModel(User.name) private readonly users: Model<User>) {}

  async get(userId: string): Promise<ProfileView> {
    const user = await this.users.findById(userId).lean<User & { createdAt?: Date }>();
    if (!user) throw new NotFoundException('User not found');
    const aiProvider = (AI_PROVIDER_IDS.includes(user.aiProvider as AiProvider)
      ? user.aiProvider
      : 'gemini') as AiProvider;
    const aiKeys = Object.fromEntries(
      AI_PROVIDER_IDS.map((p) => {
        const sealed = user.aiKeys?.[p];
        const plain = sealed ? open(sealed) : null;
        return [p, plain ? mask(plain) : null];
      }),
    ) as Record<AiProvider, string | null>;
    return {
      username: user.username,
      createdAt: user.createdAt,
      aiProvider,
      aiModel: user.aiModel ?? '',
      aiKeys,
      imageGeneration: !!aiKeys[aiProvider],
      providers: AI_PROVIDERS,
    };
  }

  async update(userId: string, dto: UpdateProfileDto): Promise<ProfileView> {
    const set: Record<string, string> = {};
    const unset: Record<string, ''> = {};
    if (dto.aiProvider !== undefined) set.aiProvider = dto.aiProvider;
    if (dto.aiModel !== undefined) set.aiModel = dto.aiModel.trim();
    for (const p of AI_PROVIDER_IDS) {
      const value = dto.aiKeys?.[p];
      if (value === undefined) continue;
      if (value.trim()) set[`aiKeys.${p}`] = seal(value.trim());
      else unset[`aiKeys.${p}`] = '';
    }
    await this.users.updateOne({ _id: userId }, { $set: set, $unset: unset });
    return this.get(userId);
  }
}
