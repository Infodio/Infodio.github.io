import DefaultTheme from 'vitepress/theme'
import { useRoute } from 'vitepress'
import { defineComponent, h, nextTick, onBeforeUnmount, watch } from 'vue'
import './style.css'

export default {
  ...DefaultTheme,
  Layout: defineComponent({
    setup() {
      const route = useRoute()
      let animation
      watch(() => route.path, async () => {
        await nextTick()
        animation?.cancel()
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
        animation = document.getElementById('VPContent')?.animate(
          [
            { opacity: 0, transform: 'translateY(8px)' },
            { opacity: 1, transform: 'translateY(0)' }
          ],
          { duration: 200, easing: 'ease-out' }
        )
      }, { flush: 'post' })
      onBeforeUnmount(() => animation?.cancel())
      return () => h(DefaultTheme.Layout)
    }
  })
}