import React from "react"
import OilImg from "@/assets/oil.png"       
import BarrelImg from "@/assets/barrel.png" 
import SeparatorImg from "@/assets/separator.png" 
import {
  House,
  ChartNoAxesColumn,  
  PieChart,
  Command,
  Frame,
  TrendingUpDown,      
  Wrench,             
} from "lucide-react"
import {
  Users,
  KeyRound,           
  UserPlus,           
  IdCardLanyard,       
  Settings2,
} from "lucide-react"

export interface NavItemConfig {
  title: string
  url: string                  //  was `path`
  icon?: React.ComponentType<any>  
  permPrefix?: string         //  show if any permission starts with this
  permAnyOf?: string[]        //  show item if user has ANY of these prefixes
  sub?: NavItemConfig[]       //  nested entries (no `icon` needed for subs)
}

const OilIcon: React.FC = () => (
    <img src={OilImg} alt="Wells" className="h-4 w-4" />
  )
  const BarrelIcon: React.FC = () => (
    <img src={BarrelImg} alt="Fields" className="h-4 w-4" />
  )
  const SeparatorIcon: React.FC = () => (
    <img src={SeparatorImg} alt="Fields" className="h-4 w-4" />
  )


export const navMainConfig: NavItemConfig[] = [
  {
    title: "Dashboard",
    url: "/dashboard",
    icon: House,
    permPrefix: "field.",
  },
  {
    title: "Fields",
    url: "/fields",
    icon: BarrelIcon,   
    permPrefix: "field.",
  },
  {
    title: "Wells",
    url: "/wells",
    icon: OilIcon,      
    permPrefix: "well.",
  },
  {
    title: "Field Data",
    url: "/measurements",
    icon: PieChart,
    permAnyOf: ["measurement.", "uploadRecord."]

  },
  {
    title: "Production",
    url: "/production",
    icon: ChartNoAxesColumn, 
    permAnyOf: ["productionRecord.", "forecastResult."]
  },
  {
    title: "Forecasts",
    url: "/forecasts",
    icon: TrendingUpDown,     
    permAnyOf: ["productionRecord.", "forecastResult."]
  },
  {
    title: "Interventions",
    url: "/interventions",
    icon: Wrench,             
    permPrefix: "intervention.",
  },
  
  {
    title: "Separator Stages",
    url: "/separator-stages",
    icon: SeparatorIcon,  
    permPrefix: "separatorStage.",
  },

]

export const navSettingsConfig: NavItemConfig[] = [
  { title: "Users",       url: "/users",       icon: Users,          permPrefix: "user." },
  { title: "Roles",       url: "/roles",       icon: IdCardLanyard,  permPrefix: "role." },      
  { title: "Groups",      url: "/groups",      icon: UserPlus,       permPrefix: "group." },    
  { title: "Permissions", url: "/permissions", icon: KeyRound,       permPrefix: "permission." },
]
