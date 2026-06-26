import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LogsModule } from '../logs/logs.module';
import { ExampleProviderAdapter } from './example-provider.adapter';
import { HeroSmsProviderAdapter } from './hero-sms-provider.adapter';

@Module({
  imports: [LogsModule],
  providers: [
    ExampleProviderAdapter,
    HeroSmsProviderAdapter,
    {
      provide: 'SMS_PROVIDER_ADAPTER',
      inject: [ConfigService, ExampleProviderAdapter, HeroSmsProviderAdapter],
      useFactory: (config: ConfigService, example: ExampleProviderAdapter, hero: HeroSmsProviderAdapter) => {
        return config.get<string>('SMS_PROVIDER_NAME') === 'hero' ? hero : example;
      }
    }
  ],
  exports: ['SMS_PROVIDER_ADAPTER']
})
export class SmsProviderModule {}
