import { createApp } from 'vue'
import { createMastok } from 'mastok'
import '@fontsource-variable/sora'
import '@fontsource-variable/ibm-plex-sans'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import './css/theme.css'
import './css/base.scss'
import './css/stage.scss'
import './css/page.scss'
import Page from './Page.vue'
import { locale } from './shell/prefs'

createApp(Page).use(createMastok({ locale })).mount('#app')
