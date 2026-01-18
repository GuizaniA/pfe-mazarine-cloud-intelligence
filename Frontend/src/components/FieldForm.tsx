import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input }  from '@/components/ui/input'
import { Label }  from '@/components/ui/label'
import Calendar28 from '@/components/calendar-28'                             
 

export interface FieldFormData {
  name:      string
  grantDate?: Date | null
  area?:     string
  location?: string
}

interface FieldFormProps {
  initialData?: FieldFormData
  onSubmit:    (data: FieldFormData) => void
  onCancel:    () => void
}

export default function FieldForm({initialData,onSubmit,onCancel}: FieldFormProps) {
  
    const [form, setForm] = useState<FieldFormData>(initialData ?? { name: initialData?.name || '', grantDate: initialData?.grantDate ? new Date(initialData.grantDate) : null, area: initialData?.area || '', location: initialData?.location || '' })
  

  return (
    <form onSubmit={e => {e.preventDefault(); onSubmit(form)}} className="space-y-6">
      {/* Name */}
      <div>
      <Label htmlFor="name" className="block mb-1">Name</Label>
        <Input
          id="name"
          value={form.name}
          onChange={e => setForm({ ...form, name: e.target.value })}
          required
          
        />
      </div>

       {/* Grant Date */}
       <div>
       {/* new Calendar28 picker */}
       <Calendar28
         label="Grant Date"
         value={form.grantDate || undefined}
         onChange={(date) => setForm({ ...form, grantDate: date })}
       />
      </div>    


      {/* Area */}
      <div>
        <Label htmlFor="area" className="block mb-1">Area</Label>
        <Input
          id="area"
          type="number"
          value={form.area}
          onChange={e => setForm({ ...form, area: e.target.value })}
          
        />
      </div>

      {/* Location */}
      <div>
      <Label htmlFor="location" className="block mb-1">Location</Label> 
        <Input
          id="location"
          value={form.location}
          onChange={e => setForm({ ...form, location: e.target.value })}
         
        />
      </div>

      {/* Actions */}
      <div className="flex justify-end space-x-2 mt-4" >
      <Button variant="outline" onClick={onCancel}>
         Cancel
       </Button>
       <Button type="submit">
         {initialData ? 'Update Field' : 'Create Field'}
       </Button>
      </div>
    </form>
  )
}
