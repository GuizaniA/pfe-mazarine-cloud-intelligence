// src/components/calendar-16.tsx
"use client"

import * as React from "react"
import { CalendarIcon, Clock2Icon } from "lucide-react"

import { Calendar } from "@/components/ui/calendar"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

type Props = {
  id?: string
  label?: string
  value: string // "YYYY-MM-DDTHH:mm" (local)
  onChange: (v: string) => void
  placeholder?: string
  timeLabel?: string
}

const DEFAULT_TIME = "08:00"

function parseParts(v?: string) {
  if (!v) return { date: undefined as Date | undefined, time: "" }
  const date = v ? new Date(v) : undefined
  return {
    date: date && !isNaN(date.getTime()) ? date : undefined,
    time: v?.split("T")[1]?.slice(0, 5) || "",
  }
}

function toLocalInputString(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0")
  const yyyy = d.getFullYear()
  const mm = pad(d.getMonth() + 1)
  const dd = pad(d.getDate())
  const hh = pad(d.getHours())
  const mi = pad(d.getMinutes())
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}`
}

export default function Calendar16Field({
  id,
  label,
  value,
  onChange,
  placeholder = "Pick date & time",
  timeLabel = "Time",
}: Props) {
  const [open, setOpen] = React.useState(false)

  // local state so you can type time before/after picking a date
  const initial = React.useMemo(() => parseParts(value), [value])
  const [localDate, setLocalDate] = React.useState<Date | undefined>(initial.date)
  const [localTime, setLocalTime] = React.useState<string>(initial.time || DEFAULT_TIME)

  // keep local state in sync if parent changes value externally
  React.useEffect(() => {
    const p = parseParts(value)
    setLocalDate(p.date)
    setLocalTime(p.time || DEFAULT_TIME)
  }, [value])

  const display = value ? value.replace("T", " ").slice(0, 16) : placeholder

  function apply(date?: Date, time?: string) {
    if (!date || !time) return
    const [hh = "0", mm = "0"] = time.split(":")
    const d = new Date(date)
    d.setHours(Number(hh), Number(mm), 0, 0)
    onChange(toLocalInputString(d))
  }

  function onSelectDate(d?: Date) {
    setLocalDate(d)
    apply(d, localTime || DEFAULT_TIME)
  }

  function onChangeTime(t: string) {
    setLocalTime(t)
    apply(localDate, t)
  }

  return (
    <div className="space-y-2">
      {label && <Label htmlFor={id}>{label}</Label>}

      <Popover modal={false} open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="w-full justify-between font-normal"
            id={id}
          >
            <span className={value ? "" : "text-muted-foreground"}>{display}</span>
            <CalendarIcon className="size-4 opacity-70" />
          </Button>
        </PopoverTrigger>

        {/* Open ABOVE, push it further up, keep away from bottom edge, cap height + scroll */}
        <PopoverContent
          side="top"
          align="end"
          alignOffset={-5}
          sideOffset={5}                            // push higher above the trigger
          avoidCollisions
          collisionPadding={{ top: 8, bottom: 10, left: 8, right: 8 }} // extra bottom safety
          className="w-[--radix-popover-trigger-width] p-0 overflow-y-auto overscroll-contain"
          style={{
            // cap to the visible viewport so it can't run under OS chrome
            maxHeight: "min(calc(70dvh - 100px), 32rem)",
          }}
          onWheel={(e) => e.stopPropagation()}
        >
          <Card className="w-full">
            <CardContent className="px-4 pb-2">
              <Calendar
                mode="single"
                captionLayout="dropdown"
                fromYear={1900}
                toYear={2100}
                selected={localDate}
                onSelect={onSelectDate}
                className="m-2 bg-transparent"
              />
            </CardContent>

            {/* Sticky footer keeps the time input visible while the calendar scrolls */}
            <CardFooter className="sticky bottom-0 z-10 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-4 py-4">
              <div className="flex w-full flex-col gap-2">
                <Label htmlFor={`${id}-time`}>{timeLabel}</Label>
                <div className="relative flex w-full items-center gap-2">
                  <Clock2Icon className="text-muted-foreground pointer-events-none absolute left-2.5 size-4 select-none" />
                  <Input
                    
                    id={`${id}-time`}
                    type="time"
                    step={60}              // minutes precision; no seconds
                    inputMode="numeric"
                    placeholder="e.g. 08:00"
                    value={localTime}
                    onChange={(e) => onChangeTime(e.target.value)}
                    className="text-foreground focus-visible:border-sidebar-accent focus-visible:ring-sidebar-accent/50 appearance-none pl-8 [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none"
                  />
                </div>
              </div>
            </CardFooter>
          </Card>
        </PopoverContent>
      </Popover>
    </div>
  )
}
