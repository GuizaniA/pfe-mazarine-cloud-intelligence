import * as React from "react"
import { CalendarIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"


export interface Calendar28Props {
  label?:    string
  value?:    Date               
  onChange:  (date: Date| undefined) => void  
}


function formatDate(date: Date | undefined) {
  if (!date) {
    return ""
  }
  
  return date.toLocaleDateString("en-US", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  })
}



export default function Calendar28({label = "Select date",value,onChange,}: Calendar28Props) {

  const [open, setOpen]   = React.useState(false)
  const [month, setMonth] = React.useState<Date | undefined>(value)

  // Keep input text in sync
  const [display, setDisplay] = React.useState(formatDate(value))

  React.useEffect(() => {
    setMonth(value)
    setDisplay(formatDate(value))
  }, [value])

  return (
    <div className="flex flex-col gap-3">
      <Label htmlFor="date" className="px-1">
      {label}
      </Label>
      <div className="relative flex gap-2">
        <Input
          id="date"
          value={display}
          placeholder="YYYY-MM-DD"
          className="text-foreground focus-visible:border-sidebar-accent focus-visible:ring-sidebar-accent/50"
          readOnly 
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault()
              setOpen(true)
            }
          }}
        />
        <Popover modal={false} open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              id="date-picker"
              variant="ghost"
              className="absolute top-1/2 right-2 size-6 -translate-y-1/2"
            >
              <CalendarIcon className="size-3.5" />
              <span className="sr-only">Select date</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent
        
            align="end"
            alignOffset={-8}
            sideOffset={10}
            avoidCollisions
            collisionPadding={{ top: 8, bottom: 10, left: 8, right: 8 }} // extra bottom safety
            className="w-[--radix-popover-trigger-width] p-0 overflow-y-auto overscroll-contain"
            style={{
              // cap to the visible viewport so it can't run under OS chrome
              maxHeight: "min(calc(70dvh - 100px), 32rem)",
            }}
            onWheel={(e) => e.stopPropagation()}
          >
            <Calendar
              mode="single"
              selected={value}
              captionLayout="dropdown"
              month={month}
              fromYear={1900}
              toYear={2100}
              onMonthChange={setMonth}
              onSelect={(date) => {
                setOpen(false)
                setDisplay(formatDate(date))
                onChange(date)  
              }}
              className="m-2"
            />
          </PopoverContent>
        </Popover>
      </div>
    </div>
  )
}
