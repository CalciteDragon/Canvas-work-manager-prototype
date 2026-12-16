import { bootstrapApplication } from '@angular/platform-browser';
import { hostedAppConfig } from './app/app.config.hosted';
import { HostedApp } from './app/app.hosted';

/** The hosted build's entry (Slice 87): `ng build --configuration production,hosted`. */
bootstrapApplication(HostedApp, hostedAppConfig)
  .catch((err) => console.error(err));
