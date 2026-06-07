'use client';

import * as React from 'react';
import { useSession } from '@/lib/auth-client';
import { useQuery, useMutation } from '@apollo/client/react';
import { graphql } from '@/src/gql';
import {
  Key,
  Trash2,
  Copy,
  Check,
  Clock,
  User as UserIcon,
  Mail,
  ShieldCheck,
  Loader2,
  Camera,
} from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';

import { useApolloClient } from '@apollo/client/react';
import { ApolloClient } from '@apollo/client';
import { uploadFile } from '@/lib/upload';
import { UploadContext } from '@/src/gql/graphql';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

// GraphQL Operations
const LIST_API_KEYS = graphql(`
  query ListApiKeys {
    apiKeys {
      id
      name
      prefix
      lastUsedAt
      createdAt
      expiresAt
    }
  }
`);

const CREATE_API_KEY = graphql(`
  mutation CreateApiKey($input: CreateApiKeyInput!) {
    createApiKey(input: $input) {
      id
      name
      key
    }
  }
`);

const REVOKE_API_KEY = graphql(`
  mutation RevokeApiKey($id: String!) {
    revokeApiKey(id: $id)
  }
`);
export default function ProfilePage() {
  const { data: session, isPending: sessionLoading } = useSession();

  const [newKeyName, setNewKeyName] = React.useState('');
  const [generatedKey, setGeneratedKey] = React.useState<string | null>(null);
  const [isDialogOpen, setIsDialogOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const apolloClient = useApolloClient();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [optimisticAvatar, setOptimisticAvatar] = React.useState<string | null>(
    null,
  );
  const [isUploading, setIsUploading] = React.useState<boolean>(false);

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
    const AVATAR_MAX = 5 * 1024 * 1024; // 5 MB

    if (!AVATAR_TYPES.includes(file.type)) {
      toast.error('Avatar must be JPEG, PNG or WebP');
      return;
    }
    if (file.size > AVATAR_MAX) {
      toast.error('Avatar must be under 5 MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setOptimisticAvatar(event.target?.result as string);
    };
    reader.readAsDataURL(file);

    setIsUploading(true);
    try {
      await uploadFile(
        apolloClient as ApolloClient,
        file,
        UploadContext.UserAvatar,
      );
      toast.success('Avatar updated');
    } catch {
      toast.error('Failed to upload avatar');
      setOptimisticAvatar(null);
    } finally {
      setIsUploading(false);
    }
  };

  const currentAvatar = optimisticAvatar || session?.user?.image;

  const {
    data: keysData,
    loading: keysLoading,
    refetch,
  } = useQuery(LIST_API_KEYS);

  const [createKey, { loading: creatingKey }] = useMutation(CREATE_API_KEY, {
    onCompleted: (data) => {
      setGeneratedKey(data.createApiKey.key);
      setIsDialogOpen(true);
      setNewKeyName('');
      refetch();
      toast.success('API Key generated successfully');
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to create API key');
    },
  });

  const [revokeKey] = useMutation(REVOKE_API_KEY, {
    onCompleted: () => {
      toast.success('API key revoked successfully');
      refetch();
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to revoke API key');
    },
  });

  const handleCreateKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    createKey({ variables: { input: { name: newKeyName } } });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  if (sessionLoading) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <Loader2
          className="h-8 w-8 animate-spin text-primary"
          aria-hidden="true"
        />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Authentication Required</CardTitle>
            <CardDescription>
              Please sign in to view your profile.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="container max-w-5xl mx-auto py-10 px-4 space-y-10 mt-14">
      {/* User Info Section */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row items-center gap-6 p-6 rounded-2xl bg-card border border-primary/10 shadow-xl backdrop-blur-md">
          <div className="relative group">
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  className="relative cursor-pointer overflow-hidden rounded-2xl ring-4 ring-primary/20 transition-all hover:ring-primary/40"
                  onClick={handleAvatarClick}
                >
                  <Avatar className="h-32 w-32 rounded-2xl transition-transform duration-300 group-hover:scale-110">
                    <AvatarImage src={currentAvatar || ''} />
                    <AvatarFallback className="text-3xl font-bold bg-primary/10 text-primary">
                      {session.user.name?.substring(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                    <Camera className="h-8 w-8 text-white" />
                  </div>
                  {isUploading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                      <Loader2
                        className="h-8 w-8 animate-spin text-primary"
                        aria-hidden="true"
                      />
                    </div>
                  )}
                </div>
              </TooltipTrigger>
              <TooltipContent>
                <p>Change profile picture</p>
              </TooltipContent>
            </Tooltip>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              className="hidden"
              accept="image/jpeg,image/png,image/webp"
            />
          </div>

          <div className="flex-1 space-y-2 text-center md:text-left">
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              {session.user.name}
            </h2>
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
              <Badge
                variant="secondary"
                className="bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
              >
                {session.user.email}
              </Badge>
              {session.user.emailVerified ? (
                <Badge className="bg-green-500/10 text-green-500 border-green-500/20">
                  <ShieldCheck className="h-3 w-3 mr-1" /> Verified
                </Badge>
              ) : (
                <Badge className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20">
                  Pending Verification
                </Badge>
              )}
            </div>
          </div>
        </div>

        <Card className="overflow-hidden border-primary/10 bg-card/50 backdrop-blur-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-xl">Personal Information</CardTitle>
            <CardDescription>
              Your account details and security status.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground flex items-center gap-1">
                <UserIcon className="h-3 w-3" /> Full Name
              </Label>
              <p className="font-medium">{session.user.name}</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground flex items-center gap-1">
                <Mail className="h-3 w-3" /> Email Address
              </Label>
              <p className="font-medium truncate">{session.user.email}</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground flex items-center gap-1">
                <ShieldCheck className="h-3 w-3" /> Verification Status
              </Label>
              <div>
                {session.user.emailVerified ? (
                  <Badge
                    variant="outline"
                    className="bg-green-500/10 text-green-500 border-green-500/20"
                  >
                    Verified
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20"
                  >
                    Pending
                  </Badge>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* API Keys Section */}
      <section className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Key className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight">
                MCP API Keys
              </h2>
              <p className="text-sm text-muted-foreground">
                Manage keys for your LogyxCode MCP server.
              </p>
            </div>
          </div>
        </div>

        <Card className="border-primary/10 bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>Generate New Key</CardTitle>
            <CardDescription>
              Create a secure key to authenticate your MCP server tool calls.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreateKey}
              className="flex gap-4 items-end max-w-lg"
            >
              <div className="grid w-full items-center gap-1.5">
                <Label htmlFor="key-name">Key Name</Label>
                <Input
                  id="key-name"
                  placeholder="e.g. Claude Code Desktop"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                />
              </div>
              <Button
                type="submit"
                disabled={creatingKey || !newKeyName.trim()}
              >
                {creatingKey ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span className="sr-only">Generating...</span>
                  </>
                ) : (
                  'Generate'
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="border-primary/10 bg-card/50 backdrop-blur-sm overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent border-primary/5">
                <TableHead>Name</TableHead>
                <TableHead>Key Prefix</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last Used</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {keysLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center">
                    <Loader2
                      className="h-6 w-6 animate-spin mx-auto text-muted-foreground"
                      aria-hidden="true"
                    />
                  </TableCell>
                </TableRow>
              ) : (keysData?.apiKeys.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="h-24 text-center text-muted-foreground"
                  >
                    No API keys found. Generate one above.
                  </TableCell>
                </TableRow>
              ) : (
                keysData?.apiKeys.map((key) => (
                  <TableRow
                    key={key.id}
                    className="hover:bg-primary/5 border-primary/5"
                  >
                    <TableCell className="font-medium">{key.name}</TableCell>
                    <TableCell>
                      <code className="px-1.5 py-0.5 rounded bg-muted text-xs font-mono">
                        {key.prefix}...
                      </code>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {format(new Date(key.createdAt), 'MMM d, yyyy')}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {key.lastUsedAt ? (
                        <div className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {format(new Date(key.lastUsedAt), 'MMM d, HH:mm')}
                        </div>
                      ) : (
                        'Never'
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => {
                          if (
                            confirm(
                              'Are you sure you want to revoke this API key? This cannot be undone.',
                            )
                          ) {
                            revokeKey({ variables: { id: key.id } });
                          }
                        }}
                        aria-label="Revoke API key"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      </section>

      {/* Generated Key Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New API Key Generated</DialogTitle>
            <DialogDescription>
              Copy this key and save it somewhere secure.{' '}
              <strong>You won&apos;t be able to see it again!</strong>
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center space-x-2 bg-muted p-4 rounded-lg border border-primary/10">
            <code className="flex-1 font-mono text-sm break-all select-all">
              {generatedKey}
            </code>
            <Button
              size="icon"
              variant="ghost"
              onClick={() => generatedKey && copyToClipboard(generatedKey)}
              aria-label="Copy API key to clipboard"
            >
              {copied ? (
                <Check className="h-4 w-4 text-green-500" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          </div>
          <div className="space-y-4 pt-4">
            <div className="p-3 rounded bg-blue-500/10 border border-blue-500/20 text-xs text-blue-500">
              <strong>How to use:</strong> Add this key to your MCP config
              headers as{' '}
              <code className="font-bold">
                &quot;Authorization&quot;: &quot;Bearer lyx_live_...&quot;
              </code>
            </div>
          </div>
          <DialogFooter className="sm:justify-start">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsDialogOpen(false)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
