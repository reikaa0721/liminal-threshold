// Package the local protocol player. Only the HTTP build needs raw MP3s.
import {execFileSync} from 'node:child_process'
import {mkdirSync,rmSync} from 'node:fs'
mkdirSync('build',{recursive:true})
rmSync('build/Nami-FM-Web.zip',{force:true})
execFileSync('zip',['-qr','../build/Nami-FM-Web.zip','.','-x','music/*.mp3'],{cwd:'dist'})
execFileSync('unzip',['-tq','build/Nami-FM-Web.zip'])
