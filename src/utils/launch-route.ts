/** A launch parameter selects only an allowlisted route, never an arbitrary URL. */
export function launchPath(value: string | null): string | null {
 if(value==='tariffs')return '/tariffs'
 if(value==='home')return '/'
 if(value==='profile')return '/profile'
 if(value && /^gift_[a-f0-9]{48}$/.test(value))return `/gift?token=${value.slice(5)}`
 return null
}
