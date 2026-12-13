import type { Metadata } from 'next'
import './globals.css'
import { ThemeProvider } from '@/shared/theme/ThemeProvider'
import { ThemeToggle } from '@/shared/theme/ThemeToggle'
import { Toaster } from '@/shared/ui/primitives/sonner'
import Nav from '@/features/navigation/Nav'
import { isAuthenticated } from '@/features/auth/server/auth'
import { Geist } from 'next/font/google'
import { cn } from '@/shared/utils/cn'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' })

export const metadata: Metadata = {
  title: 'ChipIndex',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const authed = await isAuthenticated()
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className={cn('font-sans', geist.variable)}
    >
      <body className="min-h-screen bg-background font-sans">
        <ThemeProvider>
          {authed ? (
            <Nav />
          ) : (
            <div className="flex justify-end p-4">
              <ThemeToggle />
            </div>
          )}
          <main className={cn(
            'max-w-5xl mx-auto px-4 pb-8 sm:px-8 sm:pb-10',
            authed ? 'pt-5 sm:pt-6' : 'pt-8 sm:pt-10',
          )}>
            {children}
          </main>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  )
}
