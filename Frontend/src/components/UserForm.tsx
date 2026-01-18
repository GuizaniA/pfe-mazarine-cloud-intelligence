import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { toast } from 'sonner'
import { listRoles } from '@/services/role'         
import { getFields } from '@/services/field'         

type Mode = 'create' | 'edit'

export interface UserFormProps {
  mode: Mode
  initial?: {
    email?: string
    firstName?: string | null
    lastName?: string | null
    phone?: string | null
    jobTitle?: string | null
    fieldId?: string | null
  }
  onSubmit: (payload: {
    email?: string
    roleIds?: string[]
    firstName?: string
    lastName?: string
    phone?: string
    jobTitle?: string
    fieldId?: string | null
  }) => Promise<void> | void
  onCancel: () => void
}

export default function UserForm({ mode, initial, onSubmit, onCancel }: UserFormProps) {
  const [email, setEmail] = React.useState(initial?.email ?? '')
  const [firstName, setFirstName] = React.useState(initial?.firstName ?? '')
  const [lastName, setLastName] = React.useState(initial?.lastName ?? '')
  const [phone, setPhone] = React.useState(initial?.phone ?? '')
  const [jobTitle, setJobTitle] = React.useState(initial?.jobTitle ?? '')
  const [fieldId, setFieldId] = React.useState<string | undefined>(initial?.fieldId ?? undefined)

  const [roles, setRoles] = React.useState<{ role_id: string; name: string }[]>([])
  const [roleIds, setRoleIds] = React.useState<string[]>([])
  const [fields, setFields] = React.useState<{ field_id: string; name: string }[]>([])
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (mode === 'create') {
     
      listRoles()
        .then(rs => setRoles(rs))
        .catch(() => console.error('Failed to load roles'))
    }
    
    getFields()
      .then(fs => setFields(fs))
      .catch(() => {}) 
  }, [mode])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (mode === 'create' && (!email || roleIds.length === 0)) {
      toast('Email and at least one role are required')
      return
    }
    setBusy(true)
    try {
      await onSubmit({
        ...(mode === 'create' ? { email: email.trim(), roleIds } : {}),
        firstName: firstName || undefined,
        lastName: lastName || undefined,
        phone: phone || undefined,
        jobTitle: jobTitle || undefined,
        fieldId: fieldId ?? undefined,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {mode === 'create' && (
        <div className="space-y-2">
          <Label>Email</Label>
          <Input  type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" />
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>First name</Label>
          <Input  value={firstName ?? ''} onChange={(e) => setFirstName(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label>Last name</Label>
          <Input value={lastName ?? ''} onChange={(e) => setLastName(e.target.value)} />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Phone</Label>
          <Input  value={phone ?? ''} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label>Job title</Label>
          <Input  value={jobTitle ?? ''} onChange={(e) => setJobTitle(e.target.value)} />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Field</Label>
        
        <Select
          value={fieldId ?? 'none'}                           
          onValueChange={(v) => setFieldId(v === 'none' ? undefined : v)} 
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Unassigned" />
          </SelectTrigger>
          <SelectContent>
           
            <SelectItem key="none" value="none">Unassigned</SelectItem>   {/* CHANGED */}
            {fields.map(f => (
              <SelectItem key={f.field_id} value={f.field_id}>{f.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {mode === 'create' && (
        <div className="space-y-2">
          <Label>Initial roles</Label>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto border rounded p-2">
            {roles.map(r => {
              const checked = roleIds.includes(r.role_id)
              return (
                <label key={r.role_id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="accent-amber-600"
                    checked={checked}
                    onChange={() => {
                      setRoleIds(prev => checked ? prev.filter(id => id !== r.role_id) : [...prev, r.role_id])
                    }}
                  />
                  {r.name}
                </label>
              )
            })}
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={busy}>{mode === 'create' ? 'Create user' : 'Save changes'}</Button>
      </div>
    </form>
  )
}
