'use client'

import { useState } from 'react'
import { X, Plus, Trash2 } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

interface Variant {
  id: string
  name: string
  weight: number
}

interface CreateExperimentDialogProps {
  open: boolean
  onClose: () => void
  onCreate: (data: { name: string; description: string; variants: Variant[]; goalMetric: string }) => void
}

const GOAL_METRICS = ['conversion', 'click_rate', 'form_submit', 'page_views', 'revenue']

export function CreateExperimentDialog({ open, onClose, onCreate }: CreateExperimentDialogProps) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [goalMetric, setGoalMetric] = useState('conversion')
  const [variants, setVariants] = useState<Variant[]>([
    { id: 'control', name: 'Control', weight: 0.5 },
    { id: 'variant-a', name: 'Variant A', weight: 0.5 },
  ])

  const addVariant = () => {
    const id = `variant-${Date.now()}`
    const equalWeight = 1 / (variants.length + 1)
    setVariants((prev) => [
      ...prev.map((v) => ({ ...v, weight: equalWeight })),
      { id, name: `Variant ${String.fromCharCode(65 + prev.length - 1)}`, weight: equalWeight },
    ])
  }

  const removeVariant = (id: string) => {
    if (variants.length <= 2) return
    const remaining = variants.filter((v) => v.id !== id)
    const equalWeight = 1 / remaining.length
    setVariants(remaining.map((v) => ({ ...v, weight: equalWeight })))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    onCreate({ name, description, variants, goalMetric })
    setName('')
    setDescription('')
    setVariants([
      { id: 'control', name: 'Control', weight: 0.5 },
      { id: 'variant-a', name: 'Variant A', weight: 0.5 },
    ])
    onClose()
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', damping: 30, stiffness: 400 }}
            className="fixed inset-x-4 top-[10%] max-w-lg mx-auto bg-background border rounded-2xl shadow-2xl z-50"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h2 className="text-sm font-semibold">Create Experiment</h2>
              <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={onClose}>
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>

            <form onSubmit={handleSubmit} className="px-6 py-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="exp-name" className="text-xs">Experiment name</Label>
                <Input
                  id="exp-name"
                  placeholder="e.g. Pricing page CTA button color"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="text-sm"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exp-desc" className="text-xs">Hypothesis (optional)</Label>
                <Input
                  id="exp-desc"
                  placeholder="Changing the CTA to orange will increase conversions by 10%"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Goal metric</Label>
                <div className="flex gap-1.5 flex-wrap">
                  {GOAL_METRICS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setGoalMetric(m)}
                      className={cn(
                        'px-2.5 py-1 text-xs rounded-full border capitalize transition-all',
                        goalMetric === m
                          ? 'bg-nexamind-500/15 text-nexamind-400 border-nexamind-500/30'
                          : 'border-border text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {m.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Variants</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 text-xs gap-1 px-2"
                    onClick={addVariant}
                    disabled={variants.length >= 4}
                  >
                    <Plus className="h-3 w-3" /> Add variant
                  </Button>
                </div>

                <div className="space-y-2">
                  {variants.map((v, i) => (
                    <div key={v.id} className="flex items-center gap-2">
                      <div className="flex-1">
                        <Input
                          value={v.name}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((pv) => pv.id === v.id ? { ...pv, name: e.target.value } : pv)
                            )
                          }
                          className="text-sm h-8"
                          placeholder={`Variant ${i + 1}`}
                        />
                      </div>
                      <div className="w-20 flex items-center gap-1">
                        <Input
                          type="number"
                          min="1"
                          max="99"
                          value={Math.round(v.weight * 100)}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((pv) =>
                                pv.id === v.id ? { ...pv, weight: parseInt(e.target.value) / 100 } : pv
                              )
                            )
                          }
                          className="text-sm h-8"
                        />
                        <span className="text-xs text-muted-foreground">%</span>
                      </div>
                      {i > 0 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-red-400"
                          onClick={() => removeVariant(v.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <Button type="button" variant="outline" className="flex-1 text-sm" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit" className="flex-1 text-sm" disabled={!name.trim()}>
                  Create Experiment
                </Button>
              </div>
            </form>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
