import Constants from 'expo-constants';
import { siteUrlFor } from '../core/brand';

/**
 * The GitHub repository this build came from (CI passes GITHUB_REPOSITORY), so renaming the
 * repository moves the website and the update feed with it on the next release.
 */
export const APP_REPO: string = (Constants.expoConfig?.extra?.repo as string | undefined) ?? 'JeyaVardhan-L/idea_bucket';
export const SITE_URL = siteUrlFor(APP_REPO);
