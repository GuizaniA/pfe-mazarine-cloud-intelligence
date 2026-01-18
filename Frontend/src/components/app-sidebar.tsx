import * as React from "react"

import { NavMain } from "@/components/nav-main"

import { NavUser } from "@/components/nav-user"

import {Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarRail,} from "@/components/ui/sidebar"
import mazerineLogo from "@/assets/mazarine-logo.png"

import { useAuth } from "@/store/useAuth"
import { navMainConfig, navSettingsConfig } from "@/config/navConfig"
import { useLocation } from "react-router-dom"  

export function AppSidebar(props: React.ComponentProps<typeof Sidebar>) {
  const { user } = useAuth()
  console.log (user)
  const perms = user?.permissions ?? []
  const location = useLocation() 
  
  
  const hasAnyPrefix = (prefixes: string[], userPerms: string[]) =>prefixes.some((pref) => userPerms.some((p) => p.startsWith(pref)))

  // filter helper, including nested sub‑items
  const filterItems = (items: typeof navMainConfig) =>
    items
      .map((item) => {
        const allowedTop =(Array.isArray((item as any).permAnyOf) && hasAnyPrefix((item as any).permAnyOf, perms)) || (!!item.permPrefix && perms.some((p) => p.startsWith(item.permPrefix))) ||(!item.permPrefix && !(item as any).permAnyOf)

        if (!allowedTop) return null

        let subItems
        if (item.sub) {
          subItems = item.sub.filter(
            (s:any) => (Array.isArray(s.permAnyOf) && hasAnyPrefix(s.permAnyOf, perms)) ||(!!s.permPrefix && perms.some((p) => p.startsWith(s.permPrefix))) ||(!s.permPrefix && !s.permAnyOf)
          )
        }

        // strip out permPrefix/sub for NavMain shape
        const { title, url, icon, sub } = item
        const isActive =location.pathname.startsWith(url) ||!!subItems?.some((s) => location.pathname.startsWith(s.url))
        return {
          title,
          url,
          icon,
          isActive,
          ...(subItems && subItems.length > 0
            ? { items: subItems.map(({ title, url }) => ({ title, url })) }
            : {}),
        }
      })
      .filter(Boolean)

  const mainItems = filterItems(navMainConfig)
  const settingsItems = filterItems(navSettingsConfig)

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <div className=" mx-auto transition-all duration-200 group-data-[collapsible=icon]:h-8 group-data-[collapsible=icon]:w-8">
          <div className="inline-block bg-white/20 backdrop-blur-sm p-1 rounded-md">
            <img src={mazerineLogo} alt="Mazarine Energy" className="h-10 group-data-[collapsible=icon]:h-6"/>
          </div>
         </div>
        </SidebarHeader>

      <SidebarContent>
        <NavMain items={mainItems} groupName="Platform"/>
        {settingsItems.length > 0 && (
          <NavMain groupName="User Management" items={settingsItems} />
        )}
      </SidebarContent>

      <SidebarFooter>
      
        {user && <NavUser email={user.email} />}
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}