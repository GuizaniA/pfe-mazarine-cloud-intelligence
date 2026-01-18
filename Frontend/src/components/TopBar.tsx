import React from "react";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbSeparator,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb";
import { Bell } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useBreadcrumbLabels } from "@/hooks/useBreadcrumbLabels";

export function TopBar() {
  const location = useLocation();
  // split "/fields/uuid" -> ["fields","uuid"]
  const raw = location.pathname
    .split("/")
    .filter(Boolean)
  const segments = raw
  const labels = useBreadcrumbLabels(segments)


  return (
    <div className="flex items-center flex-1">
      <Breadcrumb aria-label="breadcrumb">
        <BreadcrumbList>
                  <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/">Home</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          {labels.map((label, idx) => {
            if (label === null) {
              // Hide raw IDs if we don't have a friendly label
              return null
            }
            const href = "/" + raw.slice(0, idx + 1).join("/")
            const isLast = idx === labels.length - 1 || labels.slice(idx + 1).every(l => l === null)
            return (
              <React.Fragment key={idx}>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  {isLast ? (
                    <BreadcrumbPage>{label}</BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink asChild>
                      <Link to={href}>{label}</Link>
                    </BreadcrumbLink>
                  )}
                </BreadcrumbItem>
              </React.Fragment>
            )
          })}
         </BreadcrumbList>
      </Breadcrumb>

      <div className="flex-1" />

      <button
        type="button"
        aria-label="Notifications"
        className="relative p-2 rounded-md  focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-sidebar-accent transition-colors duration-150"
      >
        <Bell className="h-5 w-5" />
        <span className="absolute top-1 right-1 block h-2 w-2 rounded-full bg-destructive ring-1 ring-[var(--header-bg)]" />
      </button>
    </div>
  );
}
