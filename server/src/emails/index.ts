import { env } from '../env.js'
import type { Brand } from './layout.js'

export { verifyEmail } from './templates/verify.js'
export { welcomeEmail } from './templates/welcome.js'
export { resetPasswordEmail } from './templates/reset.js'
export { passwordChangedEmail } from './templates/passwordChanged.js'

export const brand = (): Brand => ({ appUrl: env.APP_URL, appName: 'Paisa' })
