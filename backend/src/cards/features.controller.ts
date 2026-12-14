import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/public.decorator.js';
import { ImageGenService } from './image-gen.service.js';

/** Tells the app which optional features this server has turned on. */
@Controller('features')
export class FeaturesController {
  constructor(private readonly images: ImageGenService) {}

  @Public()
  @Get()
  features() {
    return { imageGeneration: this.images.enabled };
  }
}
