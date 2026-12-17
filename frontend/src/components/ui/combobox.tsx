"use client"

import * as React from "react"
import { Check, ChevronsUpDown, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

export interface ComboboxOption {
  value: string
  label: string
  badge?: string
}

interface ComboboxProps {
  options: ComboboxOption[]
  value?: string
  onValueChange?: (value: string) => void
  onSearchChange?: (search: string) => void
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  disabled?: boolean
  loading?: boolean
  className?: string
  popoverClassName?: string
  tabIndex?: number
  allowCustomValue?: boolean
  customValueLabel?: (value: string) => string
  //searchable?: boolean
}

export function Combobox({
  options,
  value,
  onValueChange,
  onSearchChange,
  placeholder = "Silahkan Pilih",
  searchPlaceholder = "Cari...",
  emptyText = "Tidak ditemukan.",
  disabled = false,
  loading = false,
  className,
  popoverClassName,
  tabIndex,
  allowCustomValue = false,
  customValueLabel,
  //searchable = false,
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false)
  const [search, setSearch] = React.useState("")

  const selectedOption = options.find((option) => option.value === value)
  const trimmedSearch = search.trim()
  const canUseCustomValue =
    allowCustomValue &&
    trimmedSearch.length > 0 &&
    !options.some(
      (option) =>
        option.value.toLowerCase() === trimmedSearch.toLowerCase() ||
        option.label.toLowerCase() === trimmedSearch.toLowerCase()
    )

  React.useEffect(() => {
    if (!open) {
      setSearch("")
    }
  }, [open])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled || loading}
          tabIndex={tabIndex}
          className={cn(
            "w-full justify-between font-normal h-9 text-sm overflow-hidden",
            !value && "text-muted-foreground",
            className
          )}
        >
          {loading ? (
            <span className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading...
            </span>
          ) : selectedOption ? (
            <span className="truncate">{selectedOption.label}</span>
          ) : allowCustomValue && value && value !== "0" ? (
            <span className="truncate">{customValueLabel ? customValueLabel(value) : value}</span>
          ) : (
            placeholder
          )}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={cn("w-[var(--radix-popover-trigger-width)] min-w-[var(--radix-popover-trigger-width)] p-0", popoverClassName)}
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
      >
        <Command shouldFilter={!onSearchChange}>
          <CommandInput
            placeholder={searchPlaceholder}
            className="h-9"
            value={search}
            onValueChange={(nextValue) => {
              setSearch(nextValue)
              onSearchChange?.(nextValue)
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && canUseCustomValue) {
                const hasFilteredOptionMatch = options.some(
                  (option) =>
                    option.value.toLowerCase().includes(trimmedSearch.toLowerCase()) ||
                    option.label.toLowerCase().includes(trimmedSearch.toLowerCase())
                )
                if (!hasFilteredOptionMatch) {
                  e.preventDefault()
                  onValueChange?.(trimmedSearch)
                  setSearch("")
                  setOpen(false)
                }
              }
            }}
          />
          <CommandList>
            <CommandEmpty>{canUseCustomValue ? null : emptyText}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.value}
                  keywords={[option.label, option.value]}
                  onSelect={() => {
                    onValueChange?.(option.value === value ? "" : option.value)
                    setSearch("")
                    setOpen(false)
                  }}
                >
                  <span className="truncate">{option.label}</span>
                  {option.badge && (
                    <span className="ml-auto shrink-0 pl-2 font-mono text-[10px] text-muted-foreground">
                      {option.badge}
                    </span>
                  )}
                  <Check
                    className={cn(
                      option.badge ? "ml-1.5" : "ml-auto",
                      "h-4 w-4 shrink-0",
                      value === option.value ? "opacity-100" : "opacity-0"
                    )}
                  />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          {canUseCustomValue && (
            <div className="border-t p-1">
              <button
                type="button"
                className="flex w-full cursor-pointer items-center rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onValueChange?.(trimmedSearch)
                  setSearch("")
                  setOpen(false)
                }}
              >
                {customValueLabel ? customValueLabel(trimmedSearch) : `Gunakan "${trimmedSearch}"`}
              </button>
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  )
}
