"use client"

import {
  BadgeCheck,
  
  ChevronsUpDown,
  CreditCard,
  LogOut,
  
} from "lucide-react"

import {
  Avatar,
  AvatarFallback,
 
} from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"

import { useAuth } from "@/store/useAuth"
import { useNavigate } from "react-router-dom"

export function NavUser() {
  const { profile, logout } = useAuth()
  const navigate = useNavigate()
  
  const { isMobile } = useSidebar()
  if (!profile) return null

  const name = profile.first_name
    ? `${profile.first_name} ${profile.last_name ?? ""}`.trim()
    : profile.email

  const initials = name
    .split(" ")
    .map((w) => w[0]?.toUpperCase())
    .slice(0, 2)
    .join("")

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground transition-colors duration-200"
            >
              <Avatar className="h-8 w-8 rounded-lg bg-sidebar-accent">
                <AvatarFallback className="flex items-center justify-center rounded-lg bg-transparent text-sidebar-accent-foreground">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{name}</span>
                <span className="truncate text-xs">{profile.email}</span>
              </div>
              <ChevronsUpDown className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg  bg-popover text-popover-foreground border border-border shadow-lg transition-colors duration-200"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            {/* Profile header */}
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <Avatar className="h-8 w-8 rounded-lg bg-sidebar-accent">
                  <AvatarFallback className="flex items-center justify-center rounded-lg bg-transparent text-sidebar-accent-foreground">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">{name}</span>
                  <span className="truncate text-xs">{profile.email}</span>
                </div>
              </div>
            </DropdownMenuLabel>

            <DropdownMenuSeparator />

            {/* Example menu items */}
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={() => navigate("/profile")}>
                <BadgeCheck className="hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors duration-200" />
                Profile
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate("/change-password")}>
                <CreditCard className="hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors duration-200" />
                Change Password
              </DropdownMenuItem>
            </DropdownMenuGroup>

            <DropdownMenuSeparator />

            <DropdownMenuItem onClick={logout}>
              <LogOut className="hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors duration-200" />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
