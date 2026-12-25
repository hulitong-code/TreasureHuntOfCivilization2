// Only the version and icon resources of Electron's unsigned Windows build change.
// This helper is copied into a private scratch directory with pinned dependencies.
import { readFileSync, writeFileSync } from 'node:fs'
import { NtExecutable, NtExecutableResource } from 'pe-library'
import { Data, Resource } from 'resedit'

const [input, output, icon, appVersion] = process.argv.slice(2)
const exe = NtExecutable.from(readFileSync(input))
const resources = NtExecutableResource.from(exe)
const groups = Resource.IconGroupEntry.fromEntries(resources.entries)
const icons = Data.IconFile.from(readFileSync(icon)).icons.map(i => i.data)
if (!groups.length || !icons.length) throw new Error('缺少图标资源')
const group = groups[0]
Resource.IconGroupEntry.replaceIconsForResource(resources.entries, group.id, group.lang, icons)

const title = '文明求索2'
const version = appVersion.match(/^\d+\.\d+\.\d+/)?.[0]
for (const info of Resource.VersionInfo.fromEntries(resources.entries)) {
  for (const language of info.getAllLanguagesForStringValues()) {
    // Keep Electron's copyright notice and avoid listing its vendor as the game's publisher.
    info.removeStringValue(language, 'CompanyName')
    if (version) {
      info.setFileVersion(version + '.0', language.lang)
      info.setProductVersion(version + '.0', language.lang)
    }
    info.setStringValues(language, {
      ProductName: title, FileDescription: title,
      InternalName: title, OriginalFilename: title + '.exe'
    })
  }
  info.outputToResourceEntries(resources.entries)
}
resources.outputResource(exe)
writeFileSync(output, Buffer.from(exe.generate()))
console.log('Windows 图标已嵌入，分辨率共 ' + icons.length + ' 档')
