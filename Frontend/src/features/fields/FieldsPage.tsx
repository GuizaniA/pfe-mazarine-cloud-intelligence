import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom' 
import { Button } from '@/components/ui/button'
import FieldForm from '@/components/FieldForm'
import type {FieldFormData} from '@/components/FieldForm'
import {getFields,createField,updateField,deleteField} from '@/services/field'
import type {Field} from '@/services/field'
import {Dialog,DialogTrigger,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog'            
import {Table,TableHeader,TableRow,TableHead,TableBody,TableCell} from '@/components/ui/table'
import { toast } from 'sonner'

export default function FieldsPage() {
  const [fields, setFields]       = useState<Field[]>([])
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState<string | null>(null)
  const [showForm, setShowForm]   = useState(false)
  const [current, setCurrent]     = useState<Field | null>(null)
  const navigate = useNavigate() 

  async function load() {
    setLoading(true)
    setError(null)
    try {
      const data = await getFields()
      setFields(Array.isArray(data) ? data : []) 
    } catch (e) {
      toast('Failed to load fields:', e)
      setError('Failed to load fields.')
      setFields([]) 
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  function toDateOnly(d?: Date | null) {
    if (!d) return undefined
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }

  const handleCreate = async (data: FieldFormData) => {
    await createField({
      name: data.name,
      grantDate: toDateOnly(data.grantDate),
     
      area: data.area ? Number(data.area) : undefined,
      location: data.location,
    })
    toast('Field created') 
    setShowForm(false)
    load()
  }

  const handleUpdate = async (data: FieldFormData) => {
    if (!current) return
    await updateField(current.field_id, {
      name: data.name,
      grantDate: toDateOnly(data.grantDate),
      area: data.area ? Number(data.area) : undefined,
      location: data.location,
    })
    toast('Field updated')
    setCurrent(null)
    setShowForm(false)
    load()
  }

  const handleDelete = async (f: Field) => {
    try {
      if (!confirm(`Delete field “${f.name}”?`)) return
      await deleteField(f.field_id)
      toast('Field deleted') 
      load()
    } catch (error) {
      toast.message(' You cannot delete a field that contains wells!')
    }

  }

  return (
    <div className="space-y-6">
      {/* Header + Add Button */}
      <div className="flex justify-between items-center">

        <div className="space-y-1">
              <h1 className="text-2xl font-semibold">Fields</h1>
              <p className="text-sm text-muted-foreground">
                Manage field inventory
              </p>
         </div>
         
       <Dialog open={showForm} onOpenChange={val => {
         setShowForm(val)
         if (!val) setCurrent(null)
       }}>
         <DialogTrigger asChild>
           <Button>Add Field</Button>
         </DialogTrigger>
         <DialogContent>
           <DialogHeader>
             <DialogTitle>{current ? 'Edit Field' : 'New Field'}</DialogTitle>
           </DialogHeader>
           <FieldForm
             initialData={
               current
                 ? {
                     name:      current.name,
                     grantDate: current.grant_date ? new Date(current.grant_date) : undefined,
                     area:      current.area?.toString(),
                     location:  current.location ?? ''
                   }
                 : undefined
             }
             onCancel={() => setShowForm(false)}
             onSubmit={current ? handleUpdate : handleCreate}
           />

         </DialogContent>
       </Dialog>
      </div>

      {loading ? (
        <p>Loading…</p>
      ) : error ? (
        <p className="text-destructive">{error}</p>
      ) : (
       <Table>
         <TableHeader>
           <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
             <TableHead className="text-sidebar-foreground">Name</TableHead>
             <TableHead className="text-sidebar-foreground">Grant Date</TableHead>
             <TableHead className="text-sidebar-foreground">Area</TableHead>
             <TableHead className="text-sidebar-foreground">Location</TableHead>
             <TableHead className="text-sidebar-foreground"># Wells</TableHead>
             <TableHead className="text-sidebar-foreground">Actions</TableHead>
           </TableRow>
         </TableHeader>
         <TableBody>
           {fields.map(f => (
             <TableRow key={f.field_id}>
               <TableCell>{f.name}</TableCell>
               <TableCell>{f.grant_date?.split('T')[0] ?? '—'}</TableCell>
               <TableCell>{f.area ?? '—'}</TableCell>
               <TableCell>{f.location ?? '—'}</TableCell>
               <TableCell>{f._count?.wells ?? 0}</TableCell>
               <TableCell className="space-x-2">
                 <Button                                                  // CHANGED: View button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(`/fields/${f.field_id}`)}
                  >
                    View
                  </Button>
                 <Button
                   size="sm" 
                   variant="outline" 
                   onClick={() => {setCurrent(f); setShowForm(true) }}
                 >
                   Edit
                 </Button>
                 <Button
                   size="sm"
                   variant="destructive"
                   onClick={() => handleDelete(f)}
                 >
                   Delete
                 </Button>
               </TableCell>
             </TableRow>
           ))}
         </TableBody>
       </Table>
      )}

    </div>
  )
}