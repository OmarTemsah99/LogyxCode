import { Button } from '@/components/ui/button'
import { ModeToggle } from '@/components/ui/ModeToggle'
import React from 'react'

const HomePage = () => {
  return (
    <div>
      <div>HomePage</div>
      <Button variant='outline' size='lg' >Click Me</Button>
      <ModeToggle />
    </div>
  )
}

export default HomePage