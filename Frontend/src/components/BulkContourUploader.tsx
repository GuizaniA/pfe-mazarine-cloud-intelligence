import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {Table,TableHeader,TableRow,TableHead,TableBody,TableCell} from '@/components/ui/table'
import {createContourPoints} from '@/services/contourPoint'
import type {ContourPoint} from '@/services/contourPoint'

interface BulkContourUploaderProps {
    fieldId: string
    onDone:   () => void
  }


  export default function BulkContourUploader({ fieldId, onDone }: BulkContourUploaderProps){
    const [rawText, setRawText] = useState('')
    const [preview, setPreview] = useState<Array<{ longitude: number; latitude: number; z?: number }>>([])
    const [error, setError]     = useState<string | null>(null)
    const [loading, setLoading] = useState(false)

 // Parse either JSON array or CSV
  const handleParse = () => {
    setError(null)
    try {
      let rows: any[] = []
      if (rawText.trim().startsWith('[')) {
        rows = JSON.parse(rawText)
      } else {
        // CSV: split lines, then commas
        rows = rawText
          .trim()
          .split(/\r?\n/)
          .filter(line => line.trim() !== '') //remove empty lines
          .map(line => {
            let parts: string[];
          
            // CSV detection 
            if (line.includes(',')) {
              parts = line.split(',').map(s => s.trim());
            } 
            // Space/tab separated
            else {
              parts = line.trim().split(/\s+/);
            }

            if (parts.length < 2) throw new Error(`Invalid line: "${line}"`);

            return { longitude: parseFloat(parts[0]), latitude: parseFloat(parts[1]), z: parts[2] ? parseFloat(parts[2]) : undefined }
          })
      }

      // Validate
      const isValid = rows.every(r =>
        typeof r.longitude === 'number' &&
        typeof r.latitude === 'number' &&
        (r.z == null || typeof r.z === 'number')
      )
      if (!isValid ) throw new Error('All rows must have numeric longitude, latitude, and optional z.')
      setPreview(rows)
    } catch (e: any) {
      setError(e.message || 'Invalid format—must be JSON array , CSV or Space-separated: x y z.')
      setPreview([])
    }
  }

  const handleUpload = async () => {
    if (!preview.length) {
      setError('Nothing to upload.')
      return
    }
    setLoading(true)
    try {
      await createContourPoints(fieldId, preview)
      onDone()
    } catch (e: any) {
      setError(e.message || 'Upload failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <Label htmlFor="contour-upload">Bulk Contour Upload</Label>
      <Input
        as="textarea"
        id="contour-upload"
        rows={6}
        placeholder='Paste JSON array or CSV: "lng,lat,z" per line'
        value={rawText}
        onChange={e => setRawText(e.target.value)}
        className="font-mono text-sm"
      />
      <div className="flex space-x-2">
        <Button onClick={handleParse}>Preview</Button>
        <Button variant="secondary" onClick={() => { setRawText(''); setPreview([]); setError(null) }}>
          Clear
        </Button>
      </div>

      {error && <p className="text-destructive">{error}</p>}

      {preview.length > 0 && (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Longitude</TableHead>
                <TableHead>Latitude</TableHead>
                <TableHead>Z</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {preview.map((r, i) => (
                <TableRow key={i}>
                  <TableCell>{r.longitude}</TableCell>
                  <TableCell>{r.latitude}</TableCell>
                  <TableCell>{r.z ?? 0}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Button
            onClick={handleUpload}
            disabled={loading}
            className="mt-2"
          >
            {loading ? 'Uploading…' : `Upload ${preview.length} points`}
          </Button>
        </>
      )}
    </div>
  )




  }  